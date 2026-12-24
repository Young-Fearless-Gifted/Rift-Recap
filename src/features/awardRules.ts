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

/**
 * The awards one person can win, best first. Each goes to whoever really led
 * the week in it, and nobody takes home more than one.
 */
export const PERSONAL_AWARDS = [
  'BEST_SINGLE_GAME',
  'MOST_MVPS',
  'BIGGEST_LP_CLIMB',
  'LONGEST_WIN_STREAK',
  'MOST_IMPROVED',
  'MOST_KILLS',
  'MOST_ASSISTS',
  'BIGGEST_DAMAGE_SHARE',
  'HIGHEST_VISION',
  'BEST_FARM',
  'MOST_OBJECTIVES',
  'MOST_CHAMPIONS',
  'MOST_GAMES',
] as const

export type PersonalAward = (typeof PERSONAL_AWARDS)[number]
export type AwardKey = PersonalAward | 'CROWD_FAVORITE' | 'DUO_OF_THE_WEEK'

export const AWARD_LABELS: Record<AwardKey, string> = {
  BEST_SINGLE_GAME: 'Game of the Week',
  MOST_MVPS: 'Most MVPs',
  BIGGEST_LP_CLIMB: 'Biggest LP Climb',
  LONGEST_WIN_STREAK: 'Longest Win Streak',
  MOST_IMPROVED: 'Most Improved',
  MOST_KILLS: 'Most Kills in a Game',
  MOST_ASSISTS: 'Most Assists in a Game',
  BIGGEST_DAMAGE_SHARE: 'Biggest Damage Share',
  HIGHEST_VISION: 'Highest Vision Score',
  BEST_FARM: 'Best Farm',
  MOST_OBJECTIVES: 'Most Objectives in a Game',
  MOST_CHAMPIONS: 'Most Champions Played',
  MOST_GAMES: 'Most Ranked Games',
  CROWD_FAVORITE: 'Crowd Favorite',
  DUO_OF_THE_WEEK: 'Duo of the Week',
}

export const AWARD_EMOJI: Record<AwardKey, string> = {
  BEST_SINGLE_GAME: '🌟',
  MOST_MVPS: '👑',
  BIGGEST_LP_CLIMB: '📈',
  LONGEST_WIN_STREAK: '🔥',
  MOST_IMPROVED: '🚀',
  MOST_KILLS: '⚔️',
  MOST_ASSISTS: '🫶',
  BIGGEST_DAMAGE_SHARE: '💥',
  HIGHEST_VISION: '👁️',
  BEST_FARM: '💰',
  MOST_OBJECTIVES: '🎯',
  MOST_CHAMPIONS: '🎭',
  MOST_GAMES: '🎮',
  CROWD_FAVORITE: '📣',
  DUO_OF_THE_WEEK: '🤝',
}

/** Fewer reactions than this is not a crowd. */
export const CROWD = 2

export interface Claim {
  readonly puuid: string
  /** Higher is better. Zero or less claims nothing. */
  readonly amount: number
  readonly value: string
  readonly champion?: string
}

/**
 * One award each, to as many people as have earned one.
 *
 * Going by whoever was best at everything, six awards went to two people out of
 * eight. Now the first thing someone led the week in is theirs, and whatever
 * else they led is left out rather than handed to a runner-up, because an award
 * has to be true. A tie goes to whoever has nothing yet.
 */
export function oneEach(
  claims: Readonly<Partial<Record<PersonalAward, readonly Claim[]>>>,
): (Claim & { readonly key: PersonalAward })[] {
  const taken = new Set<string>()
  return PERSONAL_AWARDS.flatMap((key) => {
    const best = Math.max(0, ...(claims[key] ?? []).map((claim) => claim.amount))
    const winner = best > 0
      ? claims[key]!.find((claim) => claim.amount === best && !taken.has(claim.puuid))
      : undefined
    if (!winner) return []
    taken.add(winner.puuid)
    return [{ ...winner, key }]
  })
}

/** Awards go out on Sunday evening, on the players' clock. */
export const AWARDS_HOUR = 18

/**
 * Whose evening it is. Named here because the hosts run on UTC, where 18:00 is
 * 10 in the morning for this group: the first awards went out at breakfast.
 */
export const AWARDS_TIME_ZONE = 'America/Los_Angeles'

/** Guards against a second post on the same Sunday after a restart. */
const SAME_SUNDAY_MS = 12 * 60 * 60 * 1000

const HOUR_MS = 60 * 60 * 1000

const awardsClock = new Intl.DateTimeFormat('en-US', {
  timeZone: AWARDS_TIME_ZONE,
  weekday: 'short',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  hourCycle: 'h23',
})

/** The day and hour it is for the players. */
function playersClock(at: Date) {
  const parts = new Map(awardsClock.formatToParts(at).map((part) => [part.type, part.value]))
  const number = (part: Intl.DateTimeFormatPartTypes): number => Number(parts.get(part))
  return {
    sunday: parts.get('weekday') === 'Sun',
    year: number('year'), month: number('month'), day: number('day'), hour: number('hour'),
  }
}

/** The year it is for the players. */
export const playersYear = (at: Date): number => playersClock(at).year

/** When a year began for the players. Their New Year is hours after the server's. */
export function yearStart(year: number): Date {
  // Hour by hour from the UTC one, which is always the first of the two in the Americas.
  let at = Date.UTC(year, 0, 1)
  while (playersYear(new Date(at)) < year) at += HOUR_MS
  return new Date(at)
}

/** Whether this server's year in review is due: New Year's Eve, at the same hour as the awards, once. */
export function wrapDue(now: Date, wrappedYear: number | null): boolean {
  const { year, month, day, hour } = playersClock(now)
  return month === 12 && day === 31 && hour >= AWARDS_HOUR && wrappedYear !== year
}

/**
 * Whether this server's weekly awards are due.
 *
 * Sunday evening only, and at most once per Sunday. A Sunday the bot spends
 * offline is simply skipped — that week gets no awards rather than a late post
 * covering the wrong seven days.
 */
export function awardsDue(now: Date, lastPostedAt: Date | null): boolean {
  const { sunday, hour } = playersClock(now)
  if (!sunday || hour < AWARDS_HOUR) return false
  if (lastPostedAt === null) return true

  return now.getTime() - lastPostedAt.getTime() >= SAME_SUNDAY_MS
}

/** When the next weekly awards go out, on the same clock as `awardsDue`. */
export function nextAwardsAt(now: Date): Date {
  // Hour by hour, so the clocks changing on a Sunday cannot put it off by one.
  let at = Math.floor(now.getTime() / HOUR_MS) * HOUR_MS
  for (;;) {
    at += HOUR_MS
    const { sunday, hour } = playersClock(new Date(at))
    if (sunday && hour === AWARDS_HOUR) return new Date(at)
  }
}

const WEEK_MS = 7 * 24 * HOUR_MS

/** When the week that `now` is in began: at the last weekly awards. */
export const weekStart = (now: Date): Date => new Date(nextAwardsAt(now).getTime() - WEEK_MS)

/** The week’s goal for the whole server: wins with a friend on the team, in any mode. */
export interface WeeklyGoal {
  readonly wins: number
  readonly target: number
}

/** A bit more than last week, in fives. Never so far off that nobody tries. */
export const goalAfter = (lastWeek: number): number => Math.min(30, (Math.floor(lastWeek / 5) + 1) * 5)

export interface Award {
  readonly key: AwardKey
  /** Display subject — a player name, or "A + B" for the duo award. */
  readonly subject: string
  readonly value: string
  readonly champion?: string
  /** What the other half of a duo played. */
  readonly partner?: string
}

export interface WeeklyAwards {
  readonly since: Date
  readonly until: Date
  readonly awards: readonly Award[]
  /** Everyone else who played, so nobody who turned up goes unmentioned. */
  readonly also: readonly string[]
  /** The week's goal, once anyone has won a game toward it. */
  readonly goal: WeeklyGoal | null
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
