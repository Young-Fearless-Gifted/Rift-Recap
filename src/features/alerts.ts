/**
 * Everything that gets announced after a match is scored, besides the squad
 * report: highlight alerts, broken records and milestones.
 *
 * Records and milestones are always *written*, even when nothing is posted —
 * a backfill should leave the database correct and the channel quiet. Only the
 * posting is gated on freshness, the same way the squad report is.
 */
import { prisma } from '../db.ts'
import { logger } from '../logger.ts'
import type { MatchSummary } from '../riot/schemas.ts'
import { isFreshEnoughToPost, isRankedQueue } from '../matches/squad.ts'
import type { HighlightView } from '../discord/embeds.ts'
import { pageOf, withBoardButton } from '../discord/boardLink.ts'
import { post } from '../discord/poster.ts'
import { renderHighlight, renderMoment } from '../discord/render/index.ts'
import { COLORS, momentPictureUrl } from '../discord/render/tokens.ts'
import {
  announcesRecord,
  formatRecordValue,
  milestoneLabel,
  nextMilestoneLabel,
  RECORD_LABELS,
} from './alertRules.ts'
import { multiKillHighlights, rankUpHighlights, type Highlight } from './highlights.ts'
import { checkRecords } from './records.ts'
import { checkMilestones } from './milestones.ts'
import { momentLine, type MomentKey } from './momentRules.ts'
import { checkMoments, countUpTo, firstRecordOf, type EarnedMoment } from './moments.ts'
import { QUEUE_LABELS, refreshRank, type Promotion } from './rank.ts'

export interface AlertOptions {
  /** False during a rescore: write everything, post nothing, call Riot never. */
  readonly post: boolean
  /** True while older games are still being read in, so the history has holes. */
  readonly catchingUp?: boolean
  readonly now?: number
}

/** Each kind of alert gets its own colour, so the channel reads at a glance. */
function highlightView(highlight: Highlight): HighlightView {
  if (highlight.kind === 'MULTI_KILL') {
    return {
      emoji: '🔥',
      heading: highlight.key === 'PENTAKILL' ? 'PENTAKILL' : 'QUADRA KILL',
      detail: `**${highlight.gameName}** on ${highlight.champion} · ${highlight.kills} kills that game`,
      accent: COLORS.pentakill,
      champion: highlight.champion,
    }
  }

  const queue = QUEUE_LABELS[highlight.queue] ?? highlight.queue
  return {
    emoji: '🏆',
    heading: 'RANK UP',
    detail: `**${highlight.gameName}** · ${highlight.from} → **${highlight.to}** · ${highlight.lp} LP · ${queue}`,
    accent: COLORS.rankUp,
  }
}

/**
 * Run the post-match alerts for every server that has linked players in this
 * match.
 *
 * Rank is only refreshed for a game that just happened: it is a Riot call, and
 * it always returns today's rank, so an old game has nothing to learn from it.
 * The poller reads each player's rank once after catching up on old games.
 */
export async function runAlerts(
  matchId: string,
  match: MatchSummary,
  options: AlertOptions,
): Promise<void> {
  const puuids = match.info.participants.map((participant) => participant.puuid)

  const memberships = await prisma.guildMember.findMany({
    where: { puuid: { in: puuids } },
    select: { guildId: true, puuid: true },
  })
  if (memberships.length === 0) return

  const now = options.now ?? Date.now()
  const startedAt = new Date(match.info.gameStartTimestamp ?? match.info.gameCreation)
  const fresh = isFreshEnoughToPost(startedAt, now)

  let promotions: Promotion[] = []
  // A normal game cannot move a rank, so it is not worth asking Riot about.
  if (options.post && fresh && isRankedQueue(match.info.queueId)) {
    const linked = [...new Set(memberships.map((membership) => membership.puuid))]
    for (const puuid of linked) {
      try {
        promotions = [...promotions, ...(await refreshRank(puuid))]
      } catch (error) {
        // A rank refresh failing must never cost us the records and milestones.
        logger.warn({ error, puuid }, 'rank refresh failed')
      }
    }
  }

  const byGuild = new Map<string, string[]>()
  for (const membership of memberships) {
    byGuild.set(membership.guildId, [
      ...(byGuild.get(membership.guildId) ?? []),
      membership.puuid,
    ])
  }

  for (const [guildId, guildPuuids] of byGuild) {
    const alerts: HighlightView[] = []

    // Written whether or not we post, so the database is right either way.
    const broken = await checkRecords(guildId, matchId, options)
    const reached = await checkMilestones(guildId, matchId)
    // The first game to set a record in a new server beat nobody, so it is not history.
    const records = firstRecordOf(broken.filter((record) => record.previous !== null))
    const moments = await checkMoments(guildId, matchId, match, records)
    // A card already says what it is for, so the same thing is not announced twice.
    const cardFor = (puuid: string, ...kinds: MomentKey[]): EarnedMoment | undefined =>
      moments.find((moment) => moment.puuid === puuid && kinds.includes(moment.kind))

    const highlights: Highlight[] = [
      ...(await multiKillHighlights(match, guildPuuids)).filter(
        (highlight) => !cardFor(highlight.puuid, 'PENTAKILL', 'FOUR_DOWN'),
      ),
      ...(await rankUpHighlights(
        promotions.filter((promotion) => guildPuuids.includes(promotion.puuid)),
      )),
    ]
    alerts.push(...highlights.map(highlightView))

    const names = await prisma.player.findMany({
      where: { puuid: { in: [...guildPuuids] } },
      select: { puuid: true, gameName: true },
    })
    const nameOf = new Map(names.map((player) => [player.puuid, player.gameName]))
    // What they played in this game: the portrait on the alerts it earned.
    const championOf = new Map(
      match.info.participants.map((participant) => [participant.puuid, participant.championName]),
    )

    for (const record of broken.filter(announcesRecord)) {
      if (cardFor(record.puuid, 'HISTORY')?.record === record.key) continue

      const value = formatRecordValue(record.key, record.value)
      const previous = record.previous === null
        ? ''
        : ` · previous record: ${formatRecordValue(record.key, record.previous)}`
      const champion = championOf.get(record.puuid)
      alerts.push({
        emoji: '📜',
        heading: 'NEW SERVER RECORD',
        detail: `**${nameOf.get(record.puuid) ?? 'Someone'}** · ${RECORD_LABELS[record.key]}: ${value}${previous}`,
        accent: COLORS.record,
        ...(champion ? { champion } : {}),
      })
    }

    for (const milestone of reached) {
      const champion = championOf.get(milestone.puuid)
      const next = nextMilestoneLabel(milestone)
      alerts.push({
        emoji: '🏅',
        heading: 'MILESTONE',
        detail:
          `**${nameOf.get(milestone.puuid) ?? 'Someone'}** · ${milestoneLabel(milestone)}` +
          (next ? `\n-# Next: ${next}` : ''),
        accent: COLORS.milestone,
        ...(champion ? { champion } : {}),
      })
    }

    if (alerts.length + moments.length === 0) continue

    if (!options.post || !fresh) {
      logger.debug(
        { matchId, guildId, alerts: alerts.length, cards: moments.length, fresh },
        'alerts recorded but not posted',
      )
      continue
    }

    const guild = await prisma.guild.findUnique({ where: { id: guildId } })
    if (!guild?.reportChannelId) continue

    // Everything this game earned hangs off its squad report, when there is
    // one in the same channel, so the two read as one moment.
    const report = await prisma.squadGame.findUnique({
      where: { guildId_matchId: { guildId, matchId } },
      select: { reportChannelId: true, reportMessageId: true },
    })
    const replyTo =
      report?.reportChannelId === guild.reportChannelId ? report.reportMessageId : null

    const page = moments.length > 0 ? await pageOf(guildId) : null
    for (const moment of moments) {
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
      await post(guild.reportChannelId, await withBoardButton(guildId, 'binder', drop), { replyTo })
    }

    for (const alert of alerts) {
      const card = await renderHighlight(alert)
      // A new record is a number to beat, and the page is where they all hang.
      const linked = alert.accent === COLORS.record ? await withBoardButton(guildId, 'records', card) : card
      await post(guild.reportChannelId, linked, { replyTo })
    }
    logger.info({ matchId, guildId, alerts: alerts.length, cards: moments.length }, 'alerts posted')
  }
}
