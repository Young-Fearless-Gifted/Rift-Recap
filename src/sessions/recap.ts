/** What one night's recap says, for the post, `/recap` and the picture the site draws. */
import { prisma } from '../db.ts'
import type { SessionRecapView } from '../discord/embeds.ts'
import { discordUrl, gameContribution } from '../discord/render/tokens.ts'
import { MOMENT_KEYS } from '../features/momentRules.ts'
import { matchSummary } from '../riot/schemas.ts'
import { carryOfTheNight, type SessionPlayerStat } from './sessionRules.ts'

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
  /** The carry's best game of the night. */
  readonly carryGame: SessionRecapView['carryGame']
  /** Moment cards earned that night, best kind first. */
  readonly cards: NonNullable<SessionRecapView['cards']>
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
      kills: true, deaths: true, assists: true, visionScore: true, objectiveTakedowns: true,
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

  const carry = carryOfTheNight(stats)
  // Performances come best score first, so the first of theirs is their best game.
  const best = performances.find((row) => row.puuid === carry?.puuid)
  const moments = await prisma.moment.findMany({
    where: { guildId: session.guildId, matchId: { in: matchIds }, puuid: { in: puuids } },
    orderBy: { number: 'asc' },
    select: { kind: true, number: true, player: { select: { gameName: true } } },
  })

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
    carry,
    carryGame: best
      ? { champion: best.champion, kills: best.kills, deaths: best.deaths, assists: best.assists }
      : null,
    cards: moments
      .map(({ kind, number, player }) => ({ kind, number, gameName: player.gameName }))
      .sort((a, b) => MOMENT_KEYS.indexOf(a.kind) - MOMENT_KEYS.indexOf(b.kind)),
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
    carryGame: data.carryGame,
    cards: data.cards,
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

/** The most recent session with a recap, for `/recap`. */
export async function latestRecappedSession(guildId: string): Promise<string | null> {
  const session = await prisma.session.findFirst({
    where: { guildId, recapPostedAt: { not: null } },
    orderBy: { lastGameAt: 'desc' },
    select: { id: true },
  })
  return session?.id ?? null
}
