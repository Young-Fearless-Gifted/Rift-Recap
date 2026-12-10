/**
 * Season-wide tables: `/squad` and `/leaderboard`.
 *
 * Postgres only, and scoped to one server's linked players.
 */
import { prisma } from '../db.ts'

/** A player needs this many tracked games before appearing on the leaderboard. */
export const LEADERBOARD_MIN_GAMES = 5

/** Keeps the leaderboard a top list rather than a full ranking of everyone. */
export const LEADERBOARD_SIZE = 10

export interface SeasonStat {
  readonly puuid: string
  readonly gameName: string
  readonly games: number
  readonly wins: number
  readonly avgScore: number
  readonly mvps: number
  /** Most-played champion this season — the face for their row. */
  readonly topChampion: string | null
}

/** Every linked player's season totals for this server. */
export async function seasonStats(guildId: string): Promise<SeasonStat[]> {
  const members = await prisma.guildMember.findMany({ where: { guildId }, select: { puuid: true } })
  const puuids = members.map((member) => member.puuid)
  if (puuids.length === 0) return []

  const performances = await prisma.performance.findMany({
    where: { puuid: { in: puuids } },
    select: {
      puuid: true,
      win: true,
      score: true,
      isMvp: true,
      champion: true,
      player: { select: { gameName: true } },
    },
  })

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
        gameName: performance.player.gameName,
        games: 0,
        wins: 0,
        total: 0,
        mvps: 0,
        champions: new Map<string, number>(),
      }

    tally.games += 1
    if (performance.win) tally.wins += 1
    tally.total += performance.score
    if (performance.isMvp) tally.mvps += 1
    tally.champions.set(
      performance.champion,
      (tally.champions.get(performance.champion) ?? 0) + 1,
    )
    tallies.set(performance.puuid, tally)
  }

  return [...tallies].map(([puuid, tally]) => ({
    puuid,
    gameName: tally.gameName,
    games: tally.games,
    wins: tally.wins,
    avgScore: tally.total / tally.games,
    mvps: tally.mvps,
    topChampion: mostPlayed(tally.champions),
  }))
}

/** The champion played most. Ties go to whichever name sorts first, for stability. */
function mostPlayed(champions: ReadonlyMap<string, number>): string | null {
  let best: string | null = null
  let bestGames = 0

  for (const [champion, games] of champions) {
    if (games > bestGames || (games === bestGames && best !== null && champion < best)) {
      best = champion
      bestGames = games
    }
  }
  return best
}

/**
 * The leaderboard rows: qualified players only, best average first, capped.
 *
 * The cap is what keeps this a top list — nobody is shown in a last place.
 */
export function leaderboardRows(stats: readonly SeasonStat[]): SeasonStat[] {
  return [...stats]
    .filter((stat) => stat.games >= LEADERBOARD_MIN_GAMES)
    .sort((a, b) => b.avgScore - a.avgScore || b.games - a.games)
    .slice(0, LEADERBOARD_SIZE)
}
