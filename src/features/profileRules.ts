/**
 * Pure rules for `/profile` — no database, no Discord.
 *
 * Everything here describes one player against themselves. Nothing is ranked
 * against another player, and nothing names a weakest anything.
 */
import type { ScoreBreakdown } from '../matches/scoreLeague.ts'
import { rankValue, type RankPosition } from './alertRules.ts'
import { ladderPoints } from './awardRules.ts'

export interface ChampionGame {
  readonly champion: string
  readonly win: boolean
  readonly kills: number
  readonly deaths: number
  readonly assists: number
  readonly score: number
}

export interface PoolEntry {
  readonly champion: string
  readonly games: number
  readonly wins: number
  readonly losses: number
  readonly kills: number
  readonly deaths: number
  readonly assists: number
  readonly avgScore: number
}

/** How many champions the pool lists. */
export const POOL_SIZE = 5

/** Most-played champions first, then the better average, then by name. */
export function championPool(games: readonly ChampionGame[], limit = POOL_SIZE): PoolEntry[] {
  const pool = new Map<string, Omit<PoolEntry, 'losses' | 'avgScore'> & { total: number }>()
  for (const game of games) {
    const entry = pool.get(game.champion) ?? {
      champion: game.champion, games: 0, wins: 0, kills: 0, deaths: 0, assists: 0, total: 0,
    }
    pool.set(game.champion, {
      ...entry,
      games: entry.games + 1,
      wins: entry.wins + (game.win ? 1 : 0),
      kills: entry.kills + game.kills,
      deaths: entry.deaths + game.deaths,
      assists: entry.assists + game.assists,
      total: entry.total + game.score,
    })
  }

  return [...pool.values()]
    .map(({ total, ...entry }) => ({
      ...entry,
      losses: entry.games - entry.wins,
      avgScore: total / entry.games,
    }))
    .sort((a, b) => b.games - a.games || b.avgScore - a.avgScore || a.champion.localeCompare(b.champion))
    .slice(0, limit)
}

/** How many recent games the strongest areas are averaged over. */
export const STRENGTH_GAMES = 20

/** The scoring categories a player can be strongest in, as people say them. */
export const AREA_LABELS = {
  combat: 'Combat',
  economy: 'Economy',
  vision: 'Vision',
  objectives: 'Objectives',
  utility: 'Utility',
} as const

export type Area = keyof typeof AREA_LABELS

/**
 * The player's strongest scoring categories, averaged over their games, on
 * the 0–10 scale `/rate` uses. Only the top few: listing every category
 * would put their weakest at the bottom of their own card.
 */
export function strongestAreas(
  breakdowns: readonly ScoreBreakdown[],
  count = 2,
): { readonly area: Area; readonly value: number }[] {
  return (Object.keys(AREA_LABELS) as Area[])
    .flatMap((area) => {
      const values = breakdowns
        .map((breakdown) => breakdown[area])
        .filter((value): value is number => value !== undefined)
      // A category missing from most games (economy for a support) is not theirs.
      if (values.length === 0 || values.length * 2 < breakdowns.length) return []
      return [{ area, value: (10 * values.reduce((sum, value) => sum + value, 0)) / values.length }]
    })
    .sort((a, b) => b.value - a.value)
    .slice(0, count)
}

export interface RankSnapshotLike extends RankPosition {
  readonly lp: number
}

/**
 * The highest rank in a queue's snapshots, or null when it is not a higher
 * division than where they are now. More LP in the same division is not a
 * peak worth naming: "Gold IV · peak Gold IV" says nothing.
 */
export function peakAbove(
  snapshots: readonly RankSnapshotLike[],
  current: RankSnapshotLike,
): RankSnapshotLike | null {
  const currentDivision = rankValue(current)
  if (currentDivision === null) return null

  let peak: RankSnapshotLike | null = null
  let peakPoints = -1
  for (const snapshot of snapshots) {
    const division = rankValue(snapshot)
    const points = ladderPoints(snapshot, snapshot.lp)
    if (division === null || points === null || division <= currentDivision) continue
    if (points > peakPoints) {
      peak = snapshot
      peakPoints = points
    }
  }
  return peak
}

const ROLE_ORDER = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY']

/** The role they play most. Ties go to map order, Top first, for stability. */
export function mainRole(roles: readonly (string | null)[]): string | null {
  const counts = new Map<string, number>()
  for (const role of roles) if (role) counts.set(role, (counts.get(role) ?? 0) + 1)

  let best: string | null = null
  for (const role of ROLE_ORDER) {
    const games = counts.get(role) ?? 0
    if (games > 0 && (best === null || games > (counts.get(best) ?? 0))) best = role
  }
  return best
}
