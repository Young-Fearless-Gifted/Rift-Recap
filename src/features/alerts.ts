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
import { isFreshEnoughToPost } from '../matches/squad.ts'
import type { HighlightView } from '../discord/embeds.ts'
import { post } from '../discord/poster.ts'
import { renderHighlight } from '../discord/render/index.ts'
import { COLORS } from '../discord/render/tokens.ts'
import { casterLine } from '../discord/caster/lines.ts'
import {
  formatRecordValue,
  milestoneAnnouncement,
  milestoneLabel,
  RECORD_LABELS,
} from './alertRules.ts'
import { multiKillHighlights, rankUpHighlights, type Highlight } from './highlights.ts'
import { checkRecords } from './records.ts'
import { checkMilestones } from './milestones.ts'
import { QUEUE_LABELS, refreshRank, type Promotion } from './rank.ts'

export interface AlertOptions {
  /** False during a rescore: write everything, post nothing, call Riot never. */
  readonly post: boolean
  readonly now?: number
}

/** Each kind of alert gets its own colour, so the channel reads at a glance. */
function highlightView(highlight: Highlight): HighlightView {
  if (highlight.kind === 'MULTI_KILL') {
    return {
      emoji: '🔥',
      heading: highlight.key === 'PENTAKILL' ? 'PENTAKILL' : 'QUADRAKILL',
      casterLine: casterLine(highlight.key, {
        name: highlight.gameName,
        champ: highlight.champion,
        kills: String(highlight.kills),
      }),
      detail: `${highlight.champion} · ${highlight.kills} kills`,
      accent: COLORS.pentakill,
      champion: highlight.champion,
    }
  }

  const queue = QUEUE_LABELS[highlight.queue] ?? highlight.queue
  return {
    emoji: '🏆',
    heading: 'RANK UP',
    casterLine: casterLine('RANK_UP', {
      name: highlight.gameName,
      rank: highlight.to,
      queue,
    }),
    detail: `${queue} · ${highlight.to} · ${highlight.lp} LP`,
    accent: COLORS.rankUp,
  }
}

/**
 * Run the post-match alerts for every server that has linked players in this
 * match.
 *
 * Rank is only refreshed on a live ingest: it is a Riot call, and a rank only
 * moves when someone plays, so a rescore has nothing to learn from it.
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
  if (options.post) {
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

    const highlights: Highlight[] = [
      ...(await multiKillHighlights(match, guildPuuids)),
      ...(await rankUpHighlights(
        promotions.filter((promotion) => guildPuuids.includes(promotion.puuid)),
      )),
    ]
    alerts.push(...highlights.map(highlightView))

    // Written whether or not we post, so the database is right either way.
    const broken = await checkRecords(guildId, matchId)
    const reached = await checkMilestones(guildId, matchId)

    const names = await prisma.player.findMany({
      where: { puuid: { in: [...guildPuuids] } },
      select: { puuid: true, gameName: true },
    })
    const nameOf = new Map(names.map((player) => [player.puuid, player.gameName]))

    for (const record of broken) {
      const value = formatRecordValue(record.key, record.value)
      alerts.push({
        emoji: '📜',
        heading: 'NEW SERVER RECORD',
        casterLine: casterLine('RECORD', {
          name: nameOf.get(record.puuid) ?? 'Someone',
          value,
          label: RECORD_LABELS[record.key].toLowerCase(),
        }),
        // The number it beat, never the player it was taken from.
        detail:
          record.previous === null
            ? `${RECORD_LABELS[record.key]}: ${value} — first on the board`
            : `${RECORD_LABELS[record.key]}: ${value} · previous ${formatRecordValue(record.key, record.previous)}`,
        accent: COLORS.record,
      })
    }

    for (const milestone of reached) {
      alerts.push({
        emoji: '🏅',
        heading: 'MILESTONE',
        casterLine: casterLine('MILESTONE', {
          name: nameOf.get(milestone.puuid) ?? 'Someone',
          // The caster form, not the card form: this one goes mid-sentence.
          label: milestoneAnnouncement(milestone),
        }),
        detail: milestoneLabel(milestone),
        accent: COLORS.milestone,
      })
    }

    if (alerts.length === 0) continue

    if (!options.post || !fresh) {
      logger.debug(
        { matchId, guildId, alerts: alerts.length, fresh },
        'alerts recorded but not posted',
      )
      continue
    }

    const guild = await prisma.guild.findUnique({ where: { id: guildId } })
    if (!guild?.reportChannelId) continue

    for (const alert of alerts) {
      await post(guild.reportChannelId, await renderHighlight(alert))
    }
    logger.info({ matchId, guildId, alerts: alerts.length }, 'alerts posted')
  }
}
