/**
 * Duo synergy and Full Squad stats — the database half.
 *
 * Reads Postgres only; the poller and `/link` are still the only things that
 * call Riot. The arithmetic lives in `duoRules.ts` so it can be tested.
 */
import { prisma } from '../db.ts'
import {
  duoRecordsFrom,
  stackSummaryFrom,
  type DuoRecord,
  type SquadAppearance,
  type StackSummary,
} from './duoRules.ts'

export * from './duoRules.ts'

/**
 * Every row in every squad game for this server, for players linked *here*.
 *
 * Two filters, and both are load-bearing:
 *
 * - Membership. A performances row exists for anyone linked in any server, so
 *   without this a server's duos would include players who never ran `/link`
 *   in it. Opt-in is per server.
 * - Team. If two linked players met as opponents, that match has a row for
 *   each of them, and counting both would invent a duo that never played
 *   together.
 */
export async function squadAppearances(guildId: string): Promise<SquadAppearance[]> {
  const squadGames = await prisma.squadGame.findMany({
    where: { guildId },
    select: { matchId: true, teamId: true, isFullSquad: true },
  })
  if (squadGames.length === 0) return []

  const members = await prisma.guildMember.findMany({
    where: { guildId },
    select: { puuid: true },
  })
  if (members.length === 0) return []

  const performances = await prisma.performance.findMany({
    where: {
      matchId: { in: squadGames.map((game) => game.matchId) },
      puuid: { in: members.map((member) => member.puuid) },
    },
    select: {
      matchId: true, puuid: true, teamId: true, win: true, score: true, champion: true,
      kills: true, deaths: true, assists: true,
      objectiveTakedowns: true, visionScore: true, isMvp: true,
    },
  })

  // When each game was and how long it ran: the order a win streak is counted
  // in, and the hours the stack has spent together.
  const matches = await prisma.match.findMany({
    where: { matchId: { in: squadGames.map((game) => game.matchId) } },
    select: { matchId: true, startedAt: true, durationS: true },
  })
  const timing = new Map(matches.map((match) => [match.matchId, match]))

  const squadByMatch = new Map(squadGames.map((game) => [game.matchId, game]))

  return performances.flatMap((performance) => {
    const squadGame = squadByMatch.get(performance.matchId)
    if (!squadGame || squadGame.teamId !== performance.teamId) return []

    const match = timing.get(performance.matchId)

    return [
      {
        matchId: performance.matchId,
        puuid: performance.puuid,
        win: performance.win,
        score: performance.score,
        isFullSquad: squadGame.isFullSquad,
        champion: performance.champion,
        kills: performance.kills,
        deaths: performance.deaths,
        assists: performance.assists,
        objectiveTakedowns: performance.objectiveTakedowns,
        visionScore: performance.visionScore,
        isMvp: performance.isMvp,
        startedAt: match?.startedAt,
        durationS: match?.durationS,
      },
    ]
  })
}

export async function duoRecords(guildId: string): Promise<DuoRecord[]> {
  return duoRecordsFrom(await squadAppearances(guildId))
}

export async function stackSummary(guildId: string): Promise<StackSummary> {
  return stackSummaryFrom(await squadAppearances(guildId))
}

/** Display names for a set of puuids, for embeds that print rosters. */
export async function playerNames(
  puuids: readonly string[],
): Promise<ReadonlyMap<string, string>> {
  if (puuids.length === 0) return new Map()

  const players = await prisma.player.findMany({
    where: { puuid: { in: [...puuids] } },
    select: { puuid: true, gameName: true },
  })

  return new Map(players.map((player) => [player.puuid, player.gameName]))
}
