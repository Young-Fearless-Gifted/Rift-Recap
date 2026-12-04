/** 1st place = 10, 8th = 1, evenly spaced. */
export const PLACEMENT_STEP = 9 / 7

/**
 * Placement base, adjusted by up to ±0.5 from the player's damage-to-players
 * percentile in the lobby, then clamped to 0–10.
 */
export function scoreTft(_placement: number, _damagePercentile: number): number {
  throw new Error('scoreTft not implemented — M3')
}
