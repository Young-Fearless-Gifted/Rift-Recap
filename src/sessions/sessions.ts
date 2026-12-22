/**
 * Sessions: a run of squad games with gaps under SESSION_GAP_MS.
 *
 * `recordSessionGame` attaches each squad game as it is processed;
 * `closeIdleSessions` runs on every poll tick, finds sessions that have gone
 * quiet, and posts their recap. The recap timestamp is written before the post,
 * so a recap goes out once.
 */
import { prisma } from '../db.ts'
import { logger } from '../logger.ts'
import { withBoardButton } from '../discord/boardLink.ts'
import { post, postEmbed } from '../discord/poster.ts'
import { isFreshEnoughToPost } from '../matches/squad.ts'
import { matchSummary } from '../riot/schemas.ts'
import { sessionRecap, type SessionRecapView } from '../discord/embeds.ts'
import { renderSessionRecap } from '../discord/render/index.ts'
import { discordUrl, gameContribution } from '../discord/render/tokens.ts'
import {
  SESSION_GAP_MS,
  carryOfTheNight,
  isDueForRecap,
  joinsSession,
  type SessionPlayerStat,
} from './sessionRules.ts'

export { SESSION_GAP_MS } from './sessionRules.ts'

/**
 * Attach a squad game to the server's open session, or start a new one.
 *
 * Idempotent: re-processing the same match re-attaches it to the same session
 * instead of creating a second one.
 */
export async function recordSessionGame(guildId: string, matchId: string): Promise<string> {
  const match = await prisma.match.findUniqueOrThrow({
    where: { matchId },
    select: { startedAt: true, durationS: true },
  })

  // Session boundaries are measured from when a game ended, not when it began.
  const endedAt = new Date(match.startedAt.getTime() + match.durationS * 1000)

  const existing = await prisma.sessionMatch.findFirst({
    where: { matchId, session: { guildId } },
    select: { sessionId: true },
  })
  if (existing) return existing.sessionId

  // A game that just happened only joins an open session: one whose recap has
  // gone out is finished, and a late game deserves a recap of its own. A game
  // recovered after an outage gets no recap either way, so it goes back to the
  // night it was played, closed or not.
  const recovered = !isFreshEnoughToPost(match.startedAt)
  const sessions = await prisma.session.findMany({
    where: { guildId, ...(recovered ? {} : { recapPostedAt: null }) },
    orderBy: { lastGameAt: 'desc' },
    select: { id: true, startedAt: true, lastGameAt: true },
  })
  const joined = sessions.find((session) =>
    joinsSession(
      { startedAt: session.startedAt, endedAt: session.lastGameAt },
      { startedAt: match.startedAt, endedAt },
    ),
  )

  if (joined) {
    await prisma.session.update({
      where: { id: joined.id },
      data: {
        // A recovered game can sit either side of the session's current edges.
        startedAt: match.startedAt < joined.startedAt ? match.startedAt : joined.startedAt,
        lastGameAt: endedAt > joined.lastGameAt ? endedAt : joined.lastGameAt,
      },
    })
    await prisma.sessionMatch.create({ data: { sessionId: joined.id, matchId } })
    return joined.id
  }

  const session = await prisma.session.create({
    data: { guildId, startedAt: match.startedAt, lastGameAt: endedAt },
  })
  await prisma.sessionMatch.create({ data: { sessionId: session.id, matchId } })
  logger.debug({ guildId, sessionId: session.id, matchId }, 'session started')
  return session.id
}

export interface SessionRecapData {
  readonly sessionId: string
  readonly guildId: string
  readonly startedAt: Date
  readonly lastGameAt: Date
  readonly games: number
  readonly wins: number
  readonly highlight: string | null
  /** Squad reports from this session that were posted, in game order. */
  readonly gameLinks: readonly { readonly number: number; readonly url: string }[]
  readonly stats: readonly (SessionPlayerStat & {
    readonly gameName: string
    /** Most-played first. */
    readonly champions: readonly string[]
  })[]
  readonly carry: (SessionPlayerStat & { readonly gameName: string }) | null
}

/** Everything a recap needs, for the auto-post and for `/recap`. */
export async function sessionRecapData(sessionId: string): Promise<SessionRecapData | null> {
  const session = await prisma.session.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      guildId: true,
      startedAt: true,
      lastGameAt: true,
      matches: { select: { matchId: true } },
    },
  })
  if (!session) return null

  const matchIds = session.matches.map((row) => row.matchId)
  if (matchIds.length === 0) return null

  const squadGames = await prisma.squadGame.findMany({
    where: { guildId: session.guildId, matchId: { in: matchIds } },
    select: {
      matchId: true, teamId: true, reportChannelId: true, reportMessageId: true,
      match: { select: { raw: true } },
    },
    orderBy: [{ match: { startedAt: 'asc' } }, { matchId: 'asc' }],
  })
  const squads = new Map(squadGames.map((game, index) => [
    game.matchId, { teamId: game.teamId, number: index + 1 },
  ]))

  const members = await prisma.guildMember.findMany({
    where: { guildId: session.guildId },
    select: { puuid: true },
  })
  const puuids = members.map((member) => member.puuid)

  const linkedPerformances = await prisma.performance.findMany({
    where: { matchId: { in: matchIds }, puuid: { in: puuids } },
    orderBy: [{ score: 'desc' }, { matchId: 'asc' }, { puuid: 'asc' }],
    select: {
      matchId: true, teamId: true, champion: true, role: true,
      kills: true, assists: true, visionScore: true, objectiveTakedowns: true,
      puuid: true,
      win: true,
      score: true,
      isMvp: true,
      player: { select: { gameName: true } },
    },
  })

  const performances = linkedPerformances.filter((row) => squads.get(row.matchId)?.teamId === row.teamId)
  const winningMatches = new Set(performances.filter((row) => row.win).map((row) => row.matchId))
  // Count the squad result even when members who played that game have since unlinked.
  for (const game of squadGames) {
    if (winningMatches.has(game.matchId)) continue
    const parsed = matchSummary.safeParse(game.match.raw)
    if (parsed.success && parsed.data.info.teams.some((team) => team.teamId === game.teamId && team.win)) {
      winningMatches.add(game.matchId)
    }
  }

  let highlight: string | null = null
  for (const row of performances) {
    const game = squads.get(row.matchId)
    const contribution = gameContribution(row)
    if (!game || !contribution) continue
    highlight = `**Game ${game.number}** · ${row.player.gameName} recorded ${contribution} on ${row.champion}`
    break
  }

  const tallies = new Map<
    string,
    {
      gameName: string
      games: number
      wins: number
      total: number
      mvps: number
      champions: Map<string, number>
    }
  >()
  for (const performance of performances) {
    const tally =
      tallies.get(performance.puuid) ??
      {
        gameName: performance.player.gameName, games: 0, wins: 0, total: 0, mvps: 0,
        champions: new Map<string, number>(),
      }

    tally.games += 1
    tally.champions.set(performance.champion, (tally.champions.get(performance.champion) ?? 0) + 1)
    if (performance.win) tally.wins += 1
    tally.total += performance.score
    if (performance.isMvp) tally.mvps += 1
    tallies.set(performance.puuid, tally)
  }

  const stats = [...tallies].map(([puuid, tally]) => ({
    puuid,
    gameName: tally.gameName,
    games: tally.games,
    wins: tally.wins,
    avgScore: tally.total / tally.games,
    mvps: tally.mvps,
    champions: [...tally.champions]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([champion]) => champion),
  }))

  const gameLinks = squadGames.flatMap((game, index) =>
    game.reportChannelId && game.reportMessageId
      ? [{
          number: index + 1,
          url: discordUrl(session.guildId, game.reportChannelId, game.reportMessageId),
        }]
      : [],
  )

  return {
    sessionId: session.id,
    guildId: session.guildId,
    startedAt: session.startedAt,
    lastGameAt: session.lastGameAt,
    games: matchIds.length,
    wins: winningMatches.size,
    highlight,
    gameLinks,
    stats: stats.sort((a, b) => a.gameName.localeCompare(b.gameName)),
    carry: carryOfTheNight(stats),
  }
}

/** The recap's content, with no decision about how it is drawn. */
export async function buildSessionRecapView(
  sessionId: string,
): Promise<SessionRecapView | null> {
  const data = await sessionRecapData(sessionId)
  if (!data || data.stats.length === 0) return null

  return {
    games: data.games,
    wins: data.wins,
    highlight: data.highlight,
    gameLinks: data.gameLinks,
    startedAt: data.startedAt,
    endedAt: data.lastGameAt,
    players: data.stats.map((stat) => ({
      gameName: stat.gameName,
      games: stat.games,
      avgScore: stat.avgScore,
      mvps: stat.mvps,
      champions: stat.champions,
      isCarry: stat.puuid === data.carry?.puuid,
    })),
  }
}

/** The recap as an embed — what `/recap` replies with. */
export async function buildSessionRecap(sessionId: string) {
  const view = await buildSessionRecapView(sessionId)
  return view ? sessionRecap(view) : null
}

/**
 * Close every session that has gone quiet and post its recap.
 *
 * `recapPostedAt` is written before the post, so a crash between the two costs
 * a recap rather than causing a duplicate — the safer direction for a channel
 * other people read.
 */
export async function closeIdleSessions(now: number = Date.now()): Promise<number> {
  const open = await prisma.session.findMany({
    where: { recapPostedAt: null },
    select: { id: true, guildId: true, lastGameAt: true },
  })

  let posted = 0

  for (const session of open) {
    if (!isDueForRecap(session.lastGameAt, now)) continue

    // A session built by a backfill is closed quietly. Without this, the first
    // run after importing old games would post a recap for every past night.
    const stale = !isFreshEnoughToPost(session.lastGameAt, now)

    const view = stale ? null : await buildSessionRecapView(session.id)
    await prisma.session.update({
      where: { id: session.id },
      data: { recapPostedAt: new Date(now) },
    })
    if (stale) {
      logger.debug({ sessionId: session.id }, 'session closed without a recap: too old')
      continue
    }
    if (!view) continue

    const guild = await prisma.guild.findUnique({ where: { id: session.guildId } })
    if (!guild?.reportChannelId) continue

    const recap = await withBoardButton(session.guildId, 'games', await renderSessionRecap(view))
    if (await post(guild.reportChannelId, recap)) posted += 1
    logger.info({ sessionId: session.id, guildId: session.guildId }, 'session recap posted')
  }

  return posted
}

/** The most recent session with a recap, for `/recap`. */
export async function latestRecappedSession(guildId: string): Promise<string | null> {
  const session = await prisma.session.findFirst({
    where: { guildId, recapPostedAt: { not: null } },
    orderBy: { lastGameAt: 'desc' },
    select: { id: true },
  })
  return session?.id ?? null
}
