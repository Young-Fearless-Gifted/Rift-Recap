/**
 * Everything that comes out of a match once it is scored, besides the squad
 * report: moment cards, broken records, milestones and rank-ups.
 *
 * It happens in two steps. `recordEarned` writes it all down, and `announce`
 * posts it. The report goes out in between, because it shows the cards a game
 * earned. Only the posting is gated on freshness, so a backfill leaves the
 * database correct and the channel quiet.
 */
import { prisma } from '../db.ts'
import { logger } from '../logger.ts'
import type { MatchSummary } from '../riot/schemas.ts'
import { isFreshEnoughToPost, isRankedQueue, isRiftQueue } from '../matches/squad.ts'
import type { HighlightView } from '../discord/embeds.ts'
import { pageOf, withBoardButton } from '../discord/boardLink.ts'
import { post } from '../discord/poster.ts'
import { renderHighlight, renderMoment, withPicture } from '../discord/render/index.ts'
import { rankUpPicture } from '../discord/render/pictures.ts'
import { COLORS, championName, momentPictureUrl } from '../discord/render/tokens.ts'
import {
  announcesRecord,
  formatRecordValue,
  milestoneLabel,
  nextMilestoneLabel,
  QUEUE_LABELS,
  RECORD_LABELS,
} from './alertRules.ts'
import { FRAMES, frameAt } from './frameRules.ts'
import { multiKillHighlights, rankUpHighlights, type MultiKillHighlight, type RankUpHighlight } from './highlights.ts'
import { checkRecords, type BrokenRecord } from './records.ts'
import { checkMilestones, type ReachedMilestone } from './milestones.ts'
import { momentLine, type MomentKey } from './momentRules.ts'
import { checkMoments, countUpTo, firstRecordOf, type EarnedMoment } from './moments.ts'
import { refreshRank, type Promotion } from './rank.ts'

export interface AlertOptions {
  /** False during a rescore: write everything, post nothing, call Riot never. */
  readonly post: boolean
  /** True while older games are still being read in, so the history has holes. */
  readonly catchingUp?: boolean
  readonly now?: number
}

/** What one match earned in one server. Already written, not yet announced. */
export interface Earned {
  readonly guildId: string
  /** Its linked players who were in the match. */
  readonly puuids: readonly string[]
  readonly records: readonly BrokenRecord[]
  readonly milestones: readonly ReachedMilestone[]
  readonly moments: readonly EarnedMoment[]
}

/** Write down everything a match earned, in every server with linked players in it. */
export async function recordEarned(
  matchId: string,
  match: MatchSummary,
  options: Pick<AlertOptions, 'catchingUp'> = {},
): Promise<Earned[]> {
  const memberships = await prisma.guildMember.findMany({
    where: { puuid: { in: match.info.participants.map((participant) => participant.puuid) } },
    select: { guildId: true, puuid: true },
  })
  const byGuild = new Map<string, string[]>()
  for (const { guildId, puuid } of memberships) byGuild.set(guildId, [...(byGuild.get(guildId) ?? []), puuid])

  const earned: Earned[] = []
  for (const [guildId, puuids] of byGuild) {
    const records = await checkRecords(guildId, matchId, options)
    const milestones = await checkMilestones(guildId, matchId)
    // The first game to set a record in a new server beat nobody, so it is not history.
    const beaten = firstRecordOf(records.filter((record) => record.previous !== null))
    const moments = await checkMoments(guildId, matchId, match, beaten)
    earned.push({ guildId, puuids, records, milestones, moments })
  }
  return earned
}

const multiKillView = (highlight: MultiKillHighlight): HighlightView => ({
  emoji: '🔥',
  heading: highlight.key === 'PENTAKILL' ? 'PENTAKILL' : 'QUADRA KILL',
  detail: `**${highlight.gameName}** on ${championName(highlight.champion)} · ${highlight.kills} kills that game`,
  accent: COLORS.pentakill,
  champion: highlight.champion,
})

const rankUpView = (highlight: RankUpHighlight): HighlightView => ({
  emoji: '🏆',
  heading: `${highlight.gameName.toUpperCase()} IS ${highlight.to.toUpperCase()}`,
  detail: `**${highlight.from}** → **${highlight.to}** · ${QUEUE_LABELS[highlight.queue] ?? highlight.queue}`,
  accent: COLORS.rankUp,
})

/** Rank is a Riot call that only ever returns today's, so it is asked for a game that just happened. */
async function climbs(match: MatchSummary, earned: readonly Earned[]): Promise<Promotion[]> {
  // A normal game cannot move a rank.
  if (!isRankedQueue(match.info.queueId)) return []
  const promotions: Promotion[] = []
  for (const puuid of new Set(earned.flatMap((server) => server.puuids))) {
    try {
      promotions.push(...(await refreshRank(puuid)))
    } catch (error) {
      // A rank refresh failing must never cost us the cards and records.
      logger.warn({ error, puuid }, 'rank refresh failed')
    }
  }
  return promotions
}

/** Post what a match earned, for a game that just happened. */
export async function announce(
  matchId: string,
  match: MatchSummary,
  earned: readonly Earned[],
  options: AlertOptions,
): Promise<void> {
  const startedAt = new Date(match.info.gameStartTimestamp ?? match.info.gameCreation)
  if (earned.length === 0 || !options.post || !isFreshEnoughToPost(startedAt, options.now ?? Date.now())) return

  const promotions = await climbs(match, earned)
  for (const server of earned) await announceIn(matchId, match, server, promotions)
}

async function announceIn(
  matchId: string,
  match: MatchSummary,
  { guildId, puuids, records, milestones, moments }: Earned,
  promotions: readonly Promotion[],
): Promise<void> {
  // A card already says what it is for, so the same thing is not announced twice.
  const cardFor = (puuid: string, ...kinds: MomentKey[]): EarnedMoment | undefined =>
    moments.find((moment) => moment.puuid === puuid && kinds.includes(moment.kind))

  const multiKills = (isRiftQueue(match.info.queueId) ? await multiKillHighlights(match, puuids) : []).filter(
    (highlight) => !cardFor(highlight.puuid, 'PENTAKILL', 'FOUR_DOWN'),
  )
  const rankUps = await rankUpHighlights(promotions.filter((promotion) => puuids.includes(promotion.puuid)))

  const names = await prisma.player.findMany({
    where: { puuid: { in: [...puuids] } },
    select: { puuid: true, gameName: true },
  })
  const nameOf = new Map(names.map((player) => [player.puuid, player.gameName]))
  // What they played in this game: the portrait on the alerts it earned.
  const championOf = new Map(
    match.info.participants.map((participant) => [participant.puuid, participant.championName]),
  )
  const portrait = (puuid: string): { champion?: string } => {
    const champion = championOf.get(puuid)
    return champion ? { champion } : {}
  }

  const alerts: HighlightView[] = multiKills.map(multiKillView)
  for (const record of records.filter(announcesRecord)) {
    if (cardFor(record.puuid, 'HISTORY')?.record === record.key) continue

    const value = formatRecordValue(record.key, record.value)
    const previous = record.previous === null
      ? ''
      : ` · previous record: ${formatRecordValue(record.key, record.previous)}`
    alerts.push({
      emoji: '📜',
      heading: 'NEW SERVER RECORD',
      detail: `**${nameOf.get(record.puuid) ?? 'Someone'}** · ${RECORD_LABELS[record.key]}: ${value}${previous}`,
      accent: COLORS.record,
      ...portrait(record.puuid),
    })
  }
  for (const milestone of milestones) {
    const next = nextMilestoneLabel(milestone)
    const frame = frameAt(milestone.key, Number(milestone.detail))
    alerts.push({
      emoji: '🏅',
      heading: 'MILESTONE',
      detail:
        `**${nameOf.get(milestone.puuid) ?? 'Someone'}** · ${milestoneLabel(milestone)}` +
        (frame ? `\n🖼️ Unlocked the **${FRAMES[frame].title}** frame. Put it on with \`/card\`` : '') +
        (next ? `\n-# Next: ${next}` : ''),
      accent: COLORS.milestone,
      ...portrait(milestone.puuid),
    })
  }

  // A comeback is won by the whole team, and the report already says they all got the card.
  const comebacks = moments.filter((moment) => moment.kind === 'COMEBACK')
  const drops = comebacks.length > 1 ? moments.filter((moment) => moment.kind !== 'COMEBACK') : moments
  if (alerts.length + drops.length + rankUps.length === 0) return

  const guild = await prisma.guild.findUnique({ where: { id: guildId }, select: { reportChannelId: true } })
  const channelId = guild?.reportChannelId
  if (!channelId) return

  // Everything this game earned hangs off its squad report, when there is one
  // in the same channel, so the two read as one moment.
  const report = await prisma.squadGame.findUnique({
    where: { guildId_matchId: { guildId, matchId } },
    select: { reportChannelId: true, reportMessageId: true },
  })
  const replyTo = report?.reportChannelId === channelId ? report.reportMessageId : null
  const page = await pageOf(guildId)

  for (const highlight of rankUps) {
    const picture = rankUpPicture(page, highlight)
    const card = await withPicture(picture, () => renderHighlight(rankUpView(highlight)))
    await post(channelId, await withBoardButton(guildId, 'cards', card), { replyTo, cheer: true })
  }

  for (const moment of drops) {
    const player = match.info.participants.find((participant) => participant.puuid === moment.puuid)
    if (!player) continue
    const drop = await renderMoment({
      ...moment,
      ...player,
      gameName: nameOf.get(moment.puuid) ?? 'Someone',
      champion: player.championName,
      line: momentLine(moment),
      times: await countUpTo(guildId, moment.puuid, moment.kind, moment.number),
      queueId: match.info.queueId,
      pictureUrl: page && momentPictureUrl(page.base, moment.id),
    })
    const messageId = await post(channelId, await withBoardButton(guildId, 'binder', drop), { replyTo, cheer: true })
    // Remembered so its reactions can be counted for the Crowd Favorite.
    if (messageId) await prisma.moment.update({ where: { id: moment.id }, data: { channelId, messageId } })
  }

  for (const alert of alerts) {
    const card = await renderHighlight(alert)
    // A new record is a number to beat, and the page is where they all hang.
    const linked = alert.accent === COLORS.record ? await withBoardButton(guildId, 'records', card) : card
    await post(channelId, linked, { replyTo })
  }
  logger.info(
    { matchId, guildId, alerts: alerts.length, cards: drops.length, rankUps: rankUps.length },
    'alerts posted',
  )
}

/** Both steps at once, for a match with no report to wait for: `/link` and the scripts that replay old games. */
export async function runAlerts(matchId: string, match: MatchSummary, options: AlertOptions): Promise<void> {
  await announce(matchId, match, await recordEarned(matchId, match, options), options)
}
