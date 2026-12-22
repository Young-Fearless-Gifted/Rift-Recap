/**
 * Which of a player's games still need work.
 *
 * Pure on purpose: no Prisma, Riot client or env imports, so the rules that
 * decide whether a game is lost are tested without a database or a network.
 *
 * A poll used to read a player's last five games and nothing else. Anything
 * past the fifth was gone for good: one player was missing 16 of the 50 ranked
 * games they had played since linking. Now each player carries the point their
 * history has been read up to, and a poll reads everything since.
 */
import { REMAKE_THRESHOLD_S } from './scoreLeague.ts'

/**
 * How far before that point each poll starts again.
 *
 * A game in progress during the last poll started before it and was invisible
 * to it, and Riot sometimes publishes a match late. Games already stored are
 * skipped without a request, so a generous overlap costs nothing.
 */
export const HISTORY_OVERLAP_MS = 24 * 60 * 60 * 1_000

/** Where to start reading. Never before the player opted in, bar the overlap. */
export function historySince(player: {
  readonly historyCheckedAt: Date | null
  readonly createdAt: Date
}): Date {
  const from = player.historyCheckedAt ?? player.createdAt
  return new Date(from.getTime() - HISTORY_OVERLAP_MS)
}

/**
 * Every id from a newest-first list that arrives in pages.
 *
 * A game finishing mid-read pushes the rest down one place, so an id can turn
 * up on two pages. It is only returned once.
 */
export async function readAllPages(
  fetchPage: (start: number) => Promise<readonly string[]>,
  pageSize: number,
): Promise<string[]> {
  const ids = new Set<string>()
  for (let start = 0; ; start += pageSize) {
    const page = await fetchPage(start)
    for (const id of page) ids.add(id)
    if (page.length < pageSize) return [...ids]
  }
}

export interface StoredGame {
  readonly matchId: string
  readonly durationS: number
  /** Whether this player has a scored row for it. */
  readonly scored: boolean
}

export interface PendingGame {
  readonly matchId: string
  /** True when the match is in the database and only needs scoring: no request. */
  readonly isStored: boolean
}

/**
 * The games to process, oldest first so records and sessions read forward.
 *
 * Stored is not the same as done. A game a friend was polled for before this
 * player linked is in the database without a row for them, and needs scoring
 * but no request. A remake never gets a row, so it is not mistaken for one.
 */
export function pendingGames(
  newestFirst: readonly string[],
  stored: readonly StoredGame[],
): PendingGame[] {
  const byId = new Map(stored.map((game) => [game.matchId, game]))

  return [...newestFirst].reverse().flatMap((matchId): PendingGame[] => {
    const game = byId.get(matchId)
    if (!game) return [{ matchId, isStored: false }]
    if (game.scored || game.durationS < REMAKE_THRESHOLD_S) return []
    return [{ matchId, isStored: true }]
  })
}
