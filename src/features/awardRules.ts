/**
 * How the weekly awards are decided.
 *
 * Pure — no Prisma, Discord or env imports.
 *
 * Every award is a best. Each picker returns null when there is nothing
 * positive to celebrate, and the caller skips that award rather than handing it
 * to whoever did least badly: an award nobody earned is simply not given.
 */
import { rankValue, type RankPosition } from './alertRules.ts'

export type AwardKey =
  | 'MOST_MVPS'
  | 'BEST_SINGLE_GAME'
  | 'BIGGEST_LP_CLIMB'
  | 'MOST_IMPROVED'
  | 'LONGEST_WIN_STREAK'
  | 'DUO_OF_THE_WEEK'

export const AWARD_LABELS: Record<AwardKey, string> = {
  MOST_MVPS: 'Most MVPs',
  BEST_SINGLE_GAME: 'Game of the Week',
  BIGGEST_LP_CLIMB: 'Biggest LP Climb',
  MOST_IMPROVED: 'Most Improved',
  LONGEST_WIN_STREAK: 'Longest Win Streak',
  DUO_OF_THE_WEEK: 'Duo of the Week',
}

export const AWARD_EMOJI: Record<AwardKey, string> = {
  MOST_MVPS: '👑',
  BEST_SINGLE_GAME: '🌟',
  BIGGEST_LP_CLIMB: '📈',
  MOST_IMPROVED: '🚀',
  LONGEST_WIN_STREAK: '🔥',
  DUO_OF_THE_WEEK: '🤝',
}

/** Awards go out on Sunday evening, server local time. */
export const AWARDS_HOUR = 18

/** Guards against a second post on the same Sunday after a restart. */
const SAME_SUNDAY_MS = 12 * 60 * 60 * 1000

/**
 * Whether this server's weekly awards are due.
 *
 * Sunday evening only, and at most once per Sunday. A Sunday the bot spends
 * offline is simply skipped — that week gets no awards rather than a late post
 * covering the wrong seven days.
 */
export function awardsDue(now: Date, lastPostedAt: Date | null): boolean {
  if (now.getDay() !== 0) return false
  if (now.getHours() < AWARDS_HOUR) return false
  if (lastPostedAt === null) return true

  return now.getTime() - lastPostedAt.getTime() >= SAME_SUNDAY_MS
}

/** When the next weekly awards go out, on the same clock as `awardsDue`. */
export function nextAwardsAt(now: Date): Date {
  const next = new Date(now)
  next.setDate(next.getDate() + ((7 - next.getDay()) % 7))
  next.setHours(AWARDS_HOUR, 0, 0, 0)
  if (next <= now) next.setDate(next.getDate() + 7)
  return next
}

export interface Award {
  readonly key: AwardKey
  /** Display subject — a player name, or "A + B" for the duo award. */
  readonly subject: string
  readonly value: string
  readonly champion?: string
}

/**
 * The entry with the highest value, or null when nothing beats zero.
 *
 * The zero floor is what keeps a quiet week from producing awards nobody
 * actually earned.
 */
export function bestEntry<T>(
  entries: readonly T[],
  valueOf: (entry: T) => number,
): T | null {
  const ranked = [...entries]
    .filter((entry) => valueOf(entry) > 0)
    .sort((a, b) => valueOf(b) - valueOf(a))
  return ranked[0] ?? null
}

/**
 * A rank as one number on the whole ladder, so a climb across a tier boundary
 * measures correctly. Null when Riot sent a tier we do not know.
 */
export function ladderPoints(position: RankPosition, lp: number): number | null {
  const base = rankValue(position)
  return base === null ? null : base * 100 + lp
}

export interface RankWindow {
  readonly first: { readonly position: RankPosition; readonly lp: number }
  readonly last: { readonly position: RankPosition; readonly lp: number }
}

/**
 * How far someone climbed over the window, in LP.
 *
 * Returns null for a flat or downward week: there is no "biggest drop" award,
 * and this function cannot report one.
 */
export function lpClimb(window: RankWindow): number | null {
  const from = ladderPoints(window.first.position, window.first.lp)
  const to = ladderPoints(window.last.position, window.last.lp)
  if (from === null || to === null) return null

  const climb = to - from
  return climb > 0 ? climb : null
}

/**
 * How much a player's average score improved on the previous week.
 *
 * Null when they got no better, or when either week has too few games to
 * compare honestly.
 */
export function improvement(
  previous: { readonly games: number; readonly avgScore: number },
  current: { readonly games: number; readonly avgScore: number },
  minGames = 3,
): number | null {
  if (previous.games < minGames || current.games < minGames) return null

  const delta = current.avgScore - previous.avgScore
  return delta > 0 ? delta : null
}
