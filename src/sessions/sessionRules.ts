/**
 * When games belong to the same session, and who carried it.
 *
 * Pure — no Prisma, Discord or env imports — so the grouping is tested against
 * fixtures rather than against a live database and a real clock.
 */

/** Games within 30 minutes of each other belong to the same session. */
export const SESSION_GAP_MS = 30 * 60_000

/**
 * Whether a game joins the session that is currently open.
 *
 * Absolute difference on purpose: a backfill can hand these over out of order,
 * and a game 10 minutes *before* the session's last game is just as much part
 * of that night as one 10 minutes after it.
 */
export function joinsSession(lastGameAt: Date, gameStartedAt: Date): boolean {
  return Math.abs(gameStartedAt.getTime() - lastGameAt.getTime()) <= SESSION_GAP_MS
}

/** A session with no game for 30 minutes is over and owed a recap. */
export function isDueForRecap(lastGameAt: Date, now: number): boolean {
  return now - lastGameAt.getTime() >= SESSION_GAP_MS
}

export interface SessionPlayerStat {
  readonly puuid: string
  readonly games: number
  readonly wins: number
  readonly avgScore: number
  readonly mvps: number
}

/**
 * Carry of the Night: the best average across the session.
 *
 * One name, the same way the MVP is one name. Ties break toward more games
 * played, so a single lucky game does not take it from someone who played all
 * night. Returns null for an empty session rather than inventing a winner.
 */
export function carryOfTheNight<T extends SessionPlayerStat>(
  stats: readonly T[],
): T | null {
  return rankSessionStats(stats)[0] ?? null
}

/**
 * Session stats per player, highest average first.
 *
 * Generic so the caller's own fields — display names, for one — survive the
 * sort instead of being cast back on afterwards.
 */
export function rankSessionStats<T extends SessionPlayerStat>(stats: readonly T[]): T[] {
  return [...stats].sort((a, b) => b.avgScore - a.avgScore || b.games - a.games)
}
