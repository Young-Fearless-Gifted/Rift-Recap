/**
 * Pure squad rules — no database, no Discord, no environment. Kept separate so
 * they can be tested without a live connection.
 */

/** Queues the bot tracks. Everything else is skipped. */
export const TRACKED_QUEUE_IDS = {
  RANKED_SOLO: 420,
  RANKED_FLEX: 440,
  /**
   * Ranked 5s — Riot's premade-only queue, `RANKED_PREMADE_5x5`, on its own LP
   * ladder. It is absent from Riot's published `queues.json`; the id is taken
   * from live match-v5 and league-v4 responses.
   */
  RANKED_5S: 710,
} as const

/** A squad is 2+ linked members of one server on the same team. */
export const MIN_SQUAD_SIZE = 2
export const FULL_SQUAD_SIZE = 5

/**
 * Only games this recent get a report. Without it, backfilling history would
 * fire a report for every old game at once.
 */
export const POST_FRESHNESS_MS = 3 * 60 * 60 * 1_000

export function isFreshEnoughToPost(startedAt: Date, now: number = Date.now()): boolean {
  return now - startedAt.getTime() < POST_FRESHNESS_MS
}
