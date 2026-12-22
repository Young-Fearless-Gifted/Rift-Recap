/**
 * When games belong to the same session, and who carried it.
 *
 * Pure — no Prisma, Discord or env imports — so the grouping is tested against
 * fixtures rather than against a live database and a real clock.
 */

/**
 * Games within this much of each other belong to the same session, and a
 * session this quiet is over and owed a recap. One number does both jobs: the
 * recap cannot go out until we are confident no further game is coming, and a
 * game is invisible until it ends.
 *
 * It therefore has to exceed a whole game's length, not just the break between
 * games. Measured over real tracked games: breaks ran 4-22 minutes but games
 * ran up to 39, so grouping two back-to-back games needs roughly
 * queue + game + poll lag ≈ 50 minutes. 90 leaves room for a longer one.
 *
 * The cost of raising it is recap latency — the recap lands this long after the
 * last game ends. Raising it past POST_FRESHNESS_MS would stop recaps posting
 * at all; a test pins that.
 */
export const SESSION_GAP_MS = 90 * 60_000

export interface Span {
  readonly startedAt: Date
  readonly endedAt: Date
}

/**
 * Whether a game belongs to a session.
 *
 * Measured from when the previous game *ended* to when this one started — the
 * gap the players actually experienced. Measuring start-to-start instead adds
 * the whole length of the previous game to every gap, which splits back-to-back
 * games into separate sessions.
 *
 * Both edges are checked on purpose: recovered games arrive out of order, so
 * one can land before the session, after it, or in the middle of the night.
 */
export function joinsSession(session: Span, game: Span): boolean {
  return (
    game.startedAt.getTime() - session.endedAt.getTime() <= SESSION_GAP_MS &&
    session.startedAt.getTime() - game.endedAt.getTime() <= SESSION_GAP_MS
  )
}

/**
 * A session quiet for SESSION_GAP_MS is over and owed a recap.
 *
 * Takes the moment the last game *ended*. Given a start time it would count the
 * game's own duration as idle time, and recap a 37-minute game seconds after it
 * finished — which is exactly what it used to do.
 */
export function isDueForRecap(lastGameEndedAt: Date, now: number): boolean {
  return now - lastGameEndedAt.getTime() >= SESSION_GAP_MS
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
