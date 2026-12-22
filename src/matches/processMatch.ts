import { prisma } from '../db.ts'
import {
  squadHeading,
  squadReport,
  type SquadMemberView,
  type SquadReportView,
} from '../discord/embeds.ts'
import { withBoardButton } from '../discord/boardLink.ts'
import { post } from '../discord/poster.ts'
import { championIconUrl } from '../discord/render/champions.ts'
import { renderSquadReport } from '../discord/render/index.ts'
import { logger } from '../logger.ts'
import type { MatchSummary } from '../riot/schemas.ts'
import { BADGES, MVP, type BadgeKey } from './badges.ts'
import { recordPerformances } from './performances.ts'
import { runAlerts } from '../features/alerts.ts'
import { recordSessionGame } from '../sessions/sessions.ts'
import { scoreLobby } from './scoreLeague.ts'
import { FULL_SQUAD_SIZE, MIN_SQUAD_SIZE, isFreshEnoughToPost, mvpReason } from './squad.ts'

export {
  FULL_SQUAD_SIZE,
  MIN_SQUAD_SIZE,
  POST_FRESHNESS_MS,
  TRACKED_QUEUE_IDS,
  isFreshEnoughToPost,
} from './squad.ts'


export interface ProcessOptions {
  /** False when backfilling or rescoring: detect squads, post nothing. */
  readonly post: boolean
  readonly now?: number
}

/**
 * Per-match pipeline after ingestion: find each server's squad, record it, and
 * post the report. Only the squad's own team is ever shown.
 */
export async function processMatch(
  matchId: string,
  match: MatchSummary,
  options: ProcessOptions,
): Promise<void> {
  const now = options.now ?? Date.now()
  const puuids = match.info.participants.map((participant) => participant.puuid)

  const memberships = await prisma.guildMember.findMany({
    where: { puuid: { in: puuids } },
    select: { guildId: true, puuid: true },
  })
  if (memberships.length === 0) return

  const teamOf = new Map(puuids.map((puuid, index) => [puuid, match.info.participants[index]?.teamId ?? 0]))

  // guild -> team -> the linked players from that server on that team
  const byGuild = new Map<string, Map<number, string[]>>()
  for (const membership of memberships) {
    const teamId = teamOf.get(membership.puuid)
    if (teamId === undefined) continue

    const teams = byGuild.get(membership.guildId) ?? new Map<number, string[]>()
    teams.set(teamId, [...(teams.get(teamId) ?? []), membership.puuid])
    byGuild.set(membership.guildId, teams)
  }

  for (const [guildId, teams] of byGuild) {
    for (const [teamId, squadPuuids] of teams) {
      if (squadPuuids.length < MIN_SQUAD_SIZE) continue

      const isFullSquad = squadPuuids.length >= FULL_SQUAD_SIZE
      const existing = await prisma.squadGame.findUnique({
        where: { guildId_matchId: { guildId, matchId } },
      })

      await prisma.squadGame.upsert({
        where: { guildId_matchId: { guildId, matchId } },
        create: { guildId, matchId, teamId, size: squadPuuids.length, isFullSquad },
        update: { teamId, size: squadPuuids.length, isFullSquad },
      })

      // Sessions are built from squad games, whether or not we post anything.
      await recordSessionGame(guildId, matchId)

      // Already recorded means already reported: never post the same game twice.
      if (!options.post || existing) continue
      if (!isFreshEnoughToPost(new Date(match.info.gameStartTimestamp ?? match.info.gameCreation), now)) {
        logger.debug({ matchId, guildId }, 'match too old to post')
        continue
      }

      const guild = await prisma.guild.findUnique({ where: { id: guildId } })
      if (!guild?.reportChannelId) {
        logger.debug({ guildId }, 'no report channel set; skipping post')
        continue
      }

      const view = await buildSquadReportView(matchId, match, teamId, squadPuuids, isFullSquad)
      if (!view) continue

      const messageId = await post(
        guild.reportChannelId,
        await withBoardButton(guildId, 'games', await renderSquadReport(view)),
      )
      // Remembered so the session recap can link back here and this game's
      // alerts can reply to it.
      if (messageId) {
        await prisma.squadGame.update({
          where: { guildId_matchId: { guildId, matchId } },
          data: { reportChannelId: guild.reportChannelId, reportMessageId: messageId },
        })
      }
      logger.info(
        { matchId, guildId, posted: messageId !== null, size: squadPuuids.length, style: view.heading },
        'squad report',
      )
    }
  }
}

/**
 * Everything a renderer needs for one squad's report, and nothing about how it
 * is drawn. Both renderers consume this, so a change of surface never
 * changes what the report says.
 */
export async function buildSquadReportView(
  matchId: string,
  match: MatchSummary,
  teamId: number,
  squadPuuids: readonly string[],
  isFullSquad: boolean,
): Promise<SquadReportView | null> {
  const performances = await prisma.performance.findMany({
    where: { matchId, puuid: { in: [...squadPuuids] } },
    include: { player: true },
  })
  if (performances.length === 0) return null

  const members: SquadMemberView[] = performances.map((performance) => {
    const badge = performance.badge as BadgeKey | null
    return {
      gameName: performance.player.gameName,
      tagLine: performance.player.tagLine,
      champion: performance.champion,
      role: performance.role,
      kills: performance.kills,
      deaths: performance.deaths,
      assists: performance.assists,
      score: performance.score,
      badge: performance.badge as BadgeKey | 'MVP' | null,
      isMvp: performance.isMvp,
      csPerMinute: performance.csPerMinute,
      visionScore: performance.visionScore,
      badgeLabel: performance.isMvp
        ? `${MVP.emoji} ${MVP.label}`
        : badge
          ? `${BADGES[badge].emoji} ${BADGES[badge].label}`
          : null,
    }
  })

  const side = match.info.participants.filter((participant) => participant.teamId === teamId)
  const team = match.info.teams.find((entry) => entry.teamId === teamId)
  const win = side[0]?.win ?? false

  const mvp = members.find((member) => member.isMvp)
  const mvpLine = mvp ? `👑 MVP · ${mvp.gameName} on ${mvp.champion} · ${mvpEvidence(match, performances, mvp)}` : null

  // The portrait belongs to whoever the report leads with: the MVP, or the
  // top score when no MVP was named.
  const face = mvp ?? [...members].sort((a, b) => b.score - a.score)[0]

  return {
    queueId: match.info.queueId,
    win,
    durationS: match.info.gameDuration,
    isFullSquad,
    teamKills: side.reduce((sum, p) => sum + p.kills, 0),
    teamDeaths: side.reduce((sum, p) => sum + p.deaths, 0),
    teamAssists: side.reduce((sum, p) => sum + p.assists, 0),
    dragons: team?.objectives.dragon.kills ?? 0,
    barons: team?.objectives.baron.kills ?? 0,
    towers: team?.objectives.tower.kills ?? 0,
    heralds: team?.objectives.riftHerald.kills ?? 0,
    members,
    mvpLine,
    heading: squadHeading(isFullSquad, match.info.queueId),
    thumbnailUrl: face ? await championIconUrl(face.champion) : null,
  }
}

/** Exported so a report can be previewed without posting it. */
export async function buildSquadReport(
  matchId: string,
  match: MatchSummary,
  teamId: number,
  squadPuuids: readonly string[],
  isFullSquad: boolean,
): Promise<ReturnType<typeof squadReport> | null> {
  const view = await buildSquadReportView(matchId, match, teamId, squadPuuids, isFullSquad)
  return view ? squadReport(view) : null
}

/**
 * Re-score and re-detect the most recent matches without posting. Used when a
 * player links: games already in the database were deduped away by the poller,
 * so their rows would otherwise never be written.
 */
export async function reprocessRecent(limit = 20): Promise<number> {
  const { matchSummary } = await import('../riot/schemas.ts')
  const matches = await prisma.match.findMany({
    select: { matchId: true, raw: true },
    orderBy: { startedAt: 'desc' },
    take: limit,
  })

  let touched = 0
  for (const row of matches) {
    const parsed = matchSummary.safeParse(row.raw)
    if (!parsed.success) continue

    await recordPerformances(row.matchId, parsed.data)
    await processMatch(row.matchId, parsed.data, { post: false })
    await runAlerts(row.matchId, parsed.data, { post: false })
    touched++
  }
  return touched
}

/**
 * The MVP's strongest stat, or their KDA when there is none to name. The stat
 * is read from this game's own numbers, so it stays true even for a row still
 * holding an older formula's score.
 */
function mvpEvidence(
  match: MatchSummary,
  performances: readonly { readonly puuid: string; readonly isMvp: boolean }[],
  mvp: SquadMemberView,
): string {
  const kda = `${mvp.kills}/${mvp.deaths}/${mvp.assists}`
  const row = performances.find((performance) => performance.isMvp)
  const participant = match.info.participants.find((p) => p.puuid === row?.puuid)
  const scored = row ? scoreLobby(match).get(row.puuid) : undefined
  if (!participant || !scored) return kda
  return mvpReason(scored, participant) ?? kda
}
