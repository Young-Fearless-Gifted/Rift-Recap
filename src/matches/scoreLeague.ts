export type Role = 'TOP' | 'JUNGLE' | 'MIDDLE' | 'BOTTOM' | 'UTILITY'

export type ScoredStat =
  | 'killParticipation'
  | 'kda'
  | 'damageShare'
  | 'csPerMinute'
  | 'goldPerMinute'
  | 'visionPerMinute'

/**
 * Starting weights from the design doc — tune these against games you remember.
 * Rows are stats, columns are roles.
 */
export const ROLE_WEIGHTS: Record<ScoredStat, Record<Role, number>> = {
  killParticipation: { TOP: 1, JUNGLE: 2, MIDDLE: 1.5, BOTTOM: 1.5, UTILITY: 2 },
  kda: { TOP: 1.5, JUNGLE: 1.5, MIDDLE: 1.5, BOTTOM: 1.5, UTILITY: 1.5 },
  damageShare: { TOP: 1.5, JUNGLE: 1, MIDDLE: 2, BOTTOM: 2, UTILITY: 0.5 },
  csPerMinute: { TOP: 1.5, JUNGLE: 0.5, MIDDLE: 1.5, BOTTOM: 2, UTILITY: 0 },
  goldPerMinute: { TOP: 1, JUNGLE: 1, MIDDLE: 1, BOTTOM: 1, UTILITY: 0.5 },
  visionPerMinute: { TOP: 0.5, JUNGLE: 1, MIDDLE: 0.5, BOTTOM: 0.5, UTILITY: 2 },
}

/** A player's percentile (0–1) for each stat, measured against all 10 in the lobby. */
export type Percentiles = Record<ScoredStat, number>

/**
 * score = 10 · Σ(w_role,i · p_i) / Σ(w_role,i)
 *
 * This is a performance score for ONE game. It is never a player rating, MMR or Elo.
 */
export function scoreFromPercentiles(_percentiles: Percentiles, _role: Role): number {
  throw new Error('scoreFromPercentiles not implemented — M3')
}

/** Percentile of every scored stat for every participant in the lobby. */
export function lobbyPercentiles(_match: unknown): Map<string, Percentiles> {
  throw new Error('lobbyPercentiles not implemented — M3')
}
