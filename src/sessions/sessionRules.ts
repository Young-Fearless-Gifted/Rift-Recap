/**
 * When games belong to the same session, who played it together, and who carried it.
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

/**
 * Whether a night has enough in it for a recap. One game has already had its
 * report, and someone who lost every game alone does not need the channel told.
 */
export const worthARecap = (night: { readonly games: number; readonly wins: number; readonly friends: number }): boolean =>
  night.games >= 2 && (night.friends > 1 || night.wins > 0)

/** Every game of someone's night in order. A night that went badly shows only the ones to be proud of. */
export function proudGames<T extends {
  readonly win: boolean; readonly kills: number; readonly deaths: number; readonly assists: number
}>(games: readonly T[]): readonly T[] {
  const wins = games.filter((game) => game.win).length
  const shown = wins * 2 >= games.length
    ? games
    : games.filter((game) => game.win || game.kills + game.assists >= 2 * Math.max(1, game.deaths))
  // Their card is about one game already, so one alone has nothing to add.
  return shown.length < 2 ? [] : shown
}

export interface Stack {
  /** Sorted, so the same friends are always the same stack. */
  readonly puuids: readonly string[]
  readonly games: number
  readonly wins: number
  /** The modes they played, most games first. */
  readonly queueIds: readonly number[]
}

/** One linked player's place in one game of the night. */
export interface Seat {
  readonly game: string
  readonly side: number
  readonly puuid: string
  readonly win: boolean
  readonly queueId: number
}

/** Games of one mode typed in by hand, for the modes Riot keeps to itself. */
export interface TypedTally {
  readonly puuids: readonly string[]
  readonly queueId: number
  readonly wins: number
  readonly losses: number
}

/**
 * Every group of two or more who were on a team together that night, most games
 * first. Three friends and then the same three with a fourth are two stacks:
 * how each one went is what they want to know.
 */
export function stacksOf(seats: readonly Seat[], typed: readonly TypedTally[] = []): Stack[] {
  const teams = new Map<string, Seat[]>()
  for (const seat of seats) {
    const key = `${seat.game}|${seat.side}`
    teams.set(key, [...(teams.get(key) ?? []), seat])
  }

  const stacks = new Map<string, { puuids: string[]; games: number; wins: number; queues: Map<number, number> }>()
  const add = (people: readonly string[], queueId: number, games: number, wins: number): void => {
    const puuids = [...new Set(people)].sort()
    if (puuids.length < 2 || games === 0) return
    const stack = stacks.get(puuids.join('|')) ?? { puuids, games: 0, wins: 0, queues: new Map<number, number>() }
    stack.games += games
    stack.wins += wins
    stack.queues.set(queueId, (stack.queues.get(queueId) ?? 0) + games)
    stacks.set(puuids.join('|'), stack)
  }
  for (const team of teams.values()) add(team.map((seat) => seat.puuid), team[0]!.queueId, 1, team[0]!.win ? 1 : 0)
  for (const { puuids, queueId, wins, losses } of typed) add(puuids, queueId, wins + losses, wins)

  return [...stacks.values()]
    .map(({ queues, ...stack }) => ({
      ...stack,
      queueIds: [...queues].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([queueId]) => queueId),
    }))
    .sort((a, b) => b.games - a.games || b.puuids.length - a.puuids.length || a.puuids.join().localeCompare(b.puuids.join()))
}
