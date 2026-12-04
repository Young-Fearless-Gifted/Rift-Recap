/** Queues the bot tracks. Everything else is skipped. */
export const TRACKED_QUEUE_IDS = {
  RANKED_SOLO: 420,
  RANKED_FLEX: 440,
  RANKED_TFT: 1100,
} as const

/**
 * Per-match pipeline:
 *  1. skip untracked queues
 *  2. find linked players, grouped by guild and team
 *  3. score everyone against the full lobby, pick MVP and badges, save performances
 *  4. record a squad_games row when 2+ members shared a team (is_full_squad at 5)
 *  5. post the squad report, your team only
 *  6. check highlights, then records and milestones
 *  7. refresh ranks and fire rank-up alerts
 *
 * Because this runs per match, a friend rotating in or out needs no special case.
 */
export async function processMatch(_matchId: string): Promise<void> {
  throw new Error('processMatch not implemented — M4')
}
