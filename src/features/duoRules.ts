/**
 * Pair and lineup math over squad games.
 *
 * Pure on purpose: no Prisma, Discord or env imports, so the aggregation can be
 * tested against fixtures instead of a live database.
 *
 * Every number here describes how a pair or a lineup did *together*. Nothing in
 * this module ranks one player against another.
 */

/** One linked player's row in one squad game. */
export interface SquadAppearance {
  readonly matchId: string
  readonly puuid: string
  readonly win: boolean
  /** That player's performance score for that game, 0-10. */
  readonly score: number
  readonly isFullSquad: boolean
  /** What they played that game, for the pair's portraits. */
  readonly champion: string
}

export interface DuoRecord {
  /** Always sorted, so a pair has one stable identity. */
  readonly puuids: readonly [string, string]
  readonly games: number
  readonly wins: number
  readonly losses: number
  /** Mean of both players' scores across their shared games. */
  readonly avgScore: number
  /** Their best shared game, by the two scores averaged. */
  readonly bestMatchId: string | null
  readonly bestAvgScore: number
  /**
   * What each of them plays most *in the games they played together*, lined
   * up with `puuids`. Most-played rather than most-recent: one off-role game
   * should not change the face of a seventeen-game partnership.
   */
  readonly champions: readonly [string | null, string | null]
}

export interface LineupRecord {
  /** Sorted puuids of a Full Squad lineup. */
  readonly puuids: readonly string[]
  readonly games: number
  readonly wins: number
  readonly losses: number
  readonly avgScore: number
}

export interface StackSummary {
  readonly games: number
  readonly wins: number
  readonly losses: number
  /** Mean score across every player in every Full Squad game. */
  readonly avgScore: number
  readonly bestFive: LineupRecord | null
}

/** A pair needs this many games together before it can be crowned best duo. */
export const MIN_DUO_GAMES = 3

/** A lineup needs this many games before it can be crowned Best Five. */
export const MIN_LINEUP_GAMES = 3

export const winRate = (record: { games: number; wins: number }): number =>
  record.games === 0 ? 0 : record.wins / record.games

/** Group appearances into the games they belong to, keyed by match id. */
function byMatch(
  appearances: readonly SquadAppearance[],
): Map<string, readonly SquadAppearance[]> {
  const games = new Map<string, SquadAppearance[]>()
  for (const appearance of appearances) {
    const existing = games.get(appearance.matchId)
    if (existing) existing.push(appearance)
    else games.set(appearance.matchId, [appearance])
  }
  return games
}

interface PairTally {
  puuids: [string, string]
  games: number
  wins: number
  scoreTotal: number
  bestMatchId: string | null
  bestAvgScore: number
  /** Champion counts per player, in the same order as `puuids`. */
  champions: [Map<string, number>, Map<string, number>]
}

/** The champion played most. Ties go to the name that sorts first, for stability. */
function favourite(counts: ReadonlyMap<string, number>): string | null {
  let best: string | null = null
  let bestGames = 0

  for (const [champion, games] of counts) {
    if (games > bestGames || (games === bestGames && best !== null && champion < best)) {
      best = champion
      bestGames = games
    }
  }
  return best
}

/**
 * Every pair of linked players who were on the same team in the same game.
 *
 * A 3-stack counts for all three pairs inside it, which is what "played
 * together" means — it needs no extra table.
 */
export function duoRecordsFrom(appearances: readonly SquadAppearance[]): DuoRecord[] {
  const tallies = new Map<string, PairTally>()

  for (const [matchId, roster] of byMatch(appearances)) {
    const sorted = [...roster].sort((a, b) => a.puuid.localeCompare(b.puuid))

    for (let i = 0; i < sorted.length; i += 1) {
      for (let j = i + 1; j < sorted.length; j += 1) {
        const a = sorted[i]
        const b = sorted[j]
        if (!a || !b) continue

        const key = `${a.puuid}|${b.puuid}`
        const pairAvg = (a.score + b.score) / 2
        const tally =
          tallies.get(key) ??
          ({
            puuids: [a.puuid, b.puuid],
            games: 0,
            wins: 0,
            scoreTotal: 0,
            bestMatchId: null,
            bestAvgScore: 0,
            champions: [new Map<string, number>(), new Map<string, number>()],
          } satisfies PairTally)

        tally.games += 1
        tally.champions[0].set(a.champion, (tally.champions[0].get(a.champion) ?? 0) + 1)
        tally.champions[1].set(b.champion, (tally.champions[1].get(b.champion) ?? 0) + 1)
        // Same team in the same game, so one win flag covers the pair.
        if (a.win) tally.wins += 1
        tally.scoreTotal += pairAvg
        if (tally.bestMatchId === null || pairAvg > tally.bestAvgScore) {
          tally.bestMatchId = matchId
          tally.bestAvgScore = pairAvg
        }

        tallies.set(key, tally)
      }
    }
  }

  return [...tallies.values()].map((tally) => ({
    puuids: tally.puuids,
    games: tally.games,
    wins: tally.wins,
    losses: tally.games - tally.wins,
    avgScore: tally.scoreTotal / tally.games,
    bestMatchId: tally.bestMatchId,
    bestAvgScore: tally.bestAvgScore,
    champions: [favourite(tally.champions[0]), favourite(tally.champions[1])],
  }))
}

/** Best record together first. Ties break toward the pair with more games. */
export function rankDuos(records: readonly DuoRecord[]): DuoRecord[] {
  return [...records].sort(
    (a, b) =>
      winRate(b) - winRate(a) ||
      b.games - a.games ||
      b.avgScore - a.avgScore ||
      a.puuids[0].localeCompare(b.puuids[0]),
  )
}

/** The best duo in the server, or null when no pair has enough games yet. */
export function crownedDuo(records: readonly DuoRecord[]): DuoRecord | null {
  return rankDuos(records.filter((record) => record.games >= MIN_DUO_GAMES))[0] ?? null
}

/**
 * The pairs worth printing: those at or above an even record.
 *
 * Pairs below that still count toward their own `/duo` lookup, but they are
 * never printed in a server-wide list, because the bottom of a sorted list
 * reads as a callout and this bot does not do those.
 */
export function listedDuos(records: readonly DuoRecord[]): DuoRecord[] {
  return rankDuos(records.filter((record) => record.wins >= record.losses))
}

/** A specific pair's record together, in either argument order. */
export function duoBetween(
  records: readonly DuoRecord[],
  puuidA: string,
  puuidB: string,
): DuoRecord | null {
  const [first, second] = [puuidA, puuidB].sort((a, b) => a.localeCompare(b))
  return (
    records.find((record) => record.puuids[0] === first && record.puuids[1] === second) ?? null
  )
}

/** Full Squad lineups, grouped by exactly who was in them. */
export function lineupRecordsFrom(appearances: readonly SquadAppearance[]): LineupRecord[] {
  const tallies = new Map<string, { puuids: string[]; games: number; wins: number; scoreTotal: number; players: number }>()

  for (const [, roster] of byMatch(appearances.filter((a) => a.isFullSquad))) {
    const sorted = [...roster].sort((a, b) => a.puuid.localeCompare(b.puuid))
    const puuids = sorted.map((appearance) => appearance.puuid)
    const key = puuids.join('|')

    const tally = tallies.get(key) ?? { puuids, games: 0, wins: 0, scoreTotal: 0, players: 0 }
    tally.games += 1
    if (sorted[0]?.win) tally.wins += 1
    tally.scoreTotal += sorted.reduce((sum, appearance) => sum + appearance.score, 0)
    tally.players += sorted.length
    tallies.set(key, tally)
  }

  return [...tallies.values()].map((tally) => ({
    puuids: tally.puuids,
    games: tally.games,
    wins: tally.wins,
    losses: tally.games - tally.wins,
    avgScore: tally.players === 0 ? 0 : tally.scoreTotal / tally.players,
  }))
}

/** The lineup of five with the best record, once one has enough games. */
export function bestFive(records: readonly LineupRecord[]): LineupRecord | null {
  return (
    [...records]
      .filter((record) => record.games >= MIN_LINEUP_GAMES)
      .sort((a, b) => winRate(b) - winRate(a) || b.games - a.games || b.avgScore - a.avgScore)[0] ??
    null
  )
}

/** The whole Full Squad picture for `/stack`. */
export function stackSummaryFrom(appearances: readonly SquadAppearance[]): StackSummary {
  const fullSquad = appearances.filter((appearance) => appearance.isFullSquad)
  const lineups = lineupRecordsFrom(fullSquad)

  const games = lineups.reduce((sum, lineup) => sum + lineup.games, 0)
  const wins = lineups.reduce((sum, lineup) => sum + lineup.wins, 0)
  const scoreTotal = fullSquad.reduce((sum, appearance) => sum + appearance.score, 0)

  return {
    games,
    wins,
    losses: games - wins,
    avgScore: fullSquad.length === 0 ? 0 : scoreTotal / fullSquad.length,
    bestFive: bestFive(lineups),
  }
}
