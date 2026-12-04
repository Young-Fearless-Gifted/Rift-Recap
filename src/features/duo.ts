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
 * Every linked player's row in every squad game for this server.
 *
 * Only players on the squad's own team count: if two linked players met as
 * opponents, that match has a performances row for each of them, and counting
 * both would invent a duo that never played together.
 */
export async function squadAppearances(guildId: string): Promise<SquadAppearance[]> {
  const squadGames = await prisma.squadGame.findMany({
    where: { guildId },
    select: { matchId: true, teamId: true, isFullSquad: true },
  })
  if (squadGames.length === 0) return []

  const performances = await prisma.performance.findMany({
    where: { matchId: { in: squadGames.map((game) => game.matchId) } },
    select: { matchId: true, puuid: true, teamId: true, win: true, score: true },
  })

  const squadByMatch = new Map(squadGames.map((game) => [game.matchId, game]))

  return performances.flatMap((performance) => {
    const squadGame = squadByMatch.get(performance.matchId)
    if (!squadGame || squadGame.teamId !== performance.teamId) return []

    return [
      {
        matchId: performance.matchId,
        puuid: performance.puuid,
        win: performance.win,
        score: performance.score,
        isFullSquad: squadGame.isFullSquad,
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
