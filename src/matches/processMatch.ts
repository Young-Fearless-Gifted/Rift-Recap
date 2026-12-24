import { prisma } from '../db.ts'
import { pageOf, withBoardButton } from '../discord/boardLink.ts'
import { post } from '../discord/poster.ts'
import { renderSquadReport, withPicture } from '../discord/render/index.ts'
import { reportPicture } from '../discord/render/pictures.ts'
import { logger } from '../logger.ts'
import { sideOf, type MatchSummary } from '../riot/schemas.ts'
import { recordSessionGame } from '../sessions/sessions.ts'
import { FULL_SQUAD_SIZE, MIN_SQUAD_SIZE, isFreshEnoughToPost } from './squad.ts'
import { squadReportView } from './squadReport.ts'

export interface ProcessOptions {
  /** False when backfilling or rescoring: detect squads, post nothing. */
  readonly post: boolean
  readonly now?: number
}

/**
 * Per-match pipeline after ingestion: add the game to the night it was played,
 * find each server's squad, record it, and post the report. Only the squad's
 * own team is ever shown.
 */
export async function processMatch(
  matchId: string,
  match: MatchSummary,
  options: ProcessOptions,
): Promise<void> {
  const now = options.now ?? Date.now()
  const teamOf = new Map(match.info.participants.map((participant) => [participant.puuid, sideOf(participant)]))

  const memberships = await prisma.guildMember.findMany({
    where: { puuid: { in: [...teamOf.keys()] } },
    select: { guildId: true, puuid: true },
  })

  // guild -> team -> the linked players from that server on that team
  const byGuild = new Map<string, Map<number, string[]>>()
  for (const { guildId, puuid } of memberships) {
    const teams = byGuild.get(guildId) ?? new Map<number, string[]>()
    const teamId = teamOf.get(puuid)!
    teams.set(teamId, [...(teams.get(teamId) ?? []), puuid])
    byGuild.set(guildId, teams)
  }

  for (const [guildId, teams] of byGuild) {
    // Played alone or together, it belongs to the night.
    await recordSessionGame(guildId, matchId)

    // One report a game, so if friends ended up on both sides the bigger group gets it.
    const [teamId, squad] = [...teams].sort((a, b) => b[1].length - a[1].length)[0]!
    if (squad.length < MIN_SQUAD_SIZE) continue

    const key = { guildId_matchId: { guildId, matchId } }
    const existing = await prisma.squadGame.findUnique({ where: key })
    const row = { teamId, size: squad.length, isFullSquad: squad.length >= FULL_SQUAD_SIZE }
    await prisma.squadGame.upsert({ where: key, create: { guildId, matchId, ...row }, update: row })

    // Already recorded means already reported: never post the same game twice.
    if (!options.post || existing) continue
    if (!isFreshEnoughToPost(new Date(match.info.gameStartTimestamp ?? match.info.gameCreation), now)) {
      logger.debug({ matchId, guildId }, 'match too old to post')
      continue
    }
    await postReport(guildId, matchId)
  }
}

/** Post the report on a game this server's friends played together, and remember where it went. */
export async function postReport(guildId: string, matchId: string): Promise<string | null> {
  const guild = await prisma.guild.findUnique({ where: { id: guildId }, select: { reportChannelId: true } })
  if (!guild?.reportChannelId) {
    logger.debug({ guildId }, 'no report channel set; skipping post')
    return null
  }

  const view = await squadReportView(guildId, matchId)
  if (!view) return null

  const picture = reportPicture(await pageOf(guildId), matchId, view)
  const report = await withPicture(picture, () => renderSquadReport(view))
  const messageId = await post(
    guild.reportChannelId,
    await withBoardButton(guildId, 'games', report),
    { cheer: true },
  )
  // Remembered so the night's recap can link back here, this game's alerts can
  // reply to it, and its reactions can be counted.
  if (messageId) {
    await prisma.squadGame.update({
      where: { guildId_matchId: { guildId, matchId } },
      data: { reportChannelId: guild.reportChannelId, reportMessageId: messageId },
    })
  }
  logger.info({ matchId, guildId, posted: messageId !== null, size: view.size }, 'squad report')
  return messageId
}
