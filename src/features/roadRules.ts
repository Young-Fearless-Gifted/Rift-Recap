/**
 * How far a player is from the rank they are climbing to, and how they are
 * playing on the way. Pure: no Prisma, Discord or env imports.
 *
 * It only ever looks up the ladder: LP still to go, and LP gained. A week that
 * went the other way has no number here, the same as everywhere else, and a
 * goal that was reached once stays reached.
 */
import { championName } from '../discord/render/tokens.ts'
import { DIVISIONS, TIERS, currentWinStreak, longestWinStreak, rankLabel, seasonPeak, type SeasonRank } from './alertRules.ts'
import { ladderPoints, lpClimb } from './awardRules.ts'

/** The ranks worth climbing to. Past Master there is no ladder to stand on, only LP. */
export const GOALS = ['BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND', 'MASTER'] as const
export type Goal = (typeof GOALS)[number]

export const isGoal = (tier: string | null | undefined): tier is Goal => (GOALS as readonly (string | null | undefined)[]).includes(tier)

/** "Gold" */
export const tierName = (tier: string): string => `${tier.charAt(0)}${tier.slice(1).toLowerCase()}`

export interface RankMoment extends SeasonRank {
  readonly lp: number
  readonly capturedAt: Date
}

export interface Step {
  readonly label: string
  /** How much of it is behind them, 0 to 1. */
  readonly filled: number
  readonly standing: boolean
}

export interface Road {
  readonly goal: Goal
  /** "Silver I" */
  readonly rank: string
  readonly lp: number
  /** LP still to go, or 0 once they have been there. */
  readonly toGo: number
  /** How much of the road is behind them, 0 to 1. */
  readonly progress: number
  /** LP gained since the first rank on record. Null when there is no gain to show. */
  readonly climbed: { readonly lp: number; readonly since: Date } | null
  /** When they first reached it. */
  readonly reachedAt: Date | null
  /** The climb as stairs, with them standing on one. The last one is the goal. */
  readonly steps: readonly Step[]
}

const TIER_LP = DIVISIONS.length * 100
const tierPoints = (tier: string): number => TIERS.indexOf(tier as (typeof TIERS)[number]) * TIER_LP
const between = (value: number): number => Math.min(1, Math.max(0, value))

/** The next tier up from the best they have been this season. */
export function nextGoal(history: readonly SeasonRank[]): Goal {
  const peak = seasonPeak(history) ?? 0
  return GOALS.find((goal) => tierPoints(goal) > peak * 100) ?? 'MASTER'
}

/**
 * Takes one queue's rank history, oldest first. Null with no rank to measure
 * from. The stairs start at the tier they are in, or at `from` when that is higher.
 */
export function roadTo(goal: Goal, history: readonly RankMoment[], from?: Goal): Road | null {
  const [first, now] = [history[0], history.at(-1)]
  const points = now && ladderPoints(now, now.lp)
  if (!first || !now || points === null || points === undefined) return null

  const end = tierPoints(goal)
  const reachedAt = history.find((rank) => (ladderPoints(rank, rank.lp) ?? 0) >= end)?.capturedAt ?? null
  const at = reachedAt ? end : points

  // From the bottom of their own tier, but always with at least one tier to climb.
  const start = Math.min(
    end - TIER_LP,
    Math.max(from ? tierPoints(from) : 0, Math.floor(Math.min(at, end - 1) / TIER_LP) * TIER_LP),
  )
  const climb = lpClimb({ first: { position: first, lp: first.lp }, last: { position: now, lp: now.lp } })
  return {
    goal,
    rank: rankLabel(now),
    lp: now.lp,
    toGo: Math.max(0, end - at),
    progress: between((at - start) / (end - start)),
    climbed: climb === null ? null : { lp: climb, since: first.capturedAt },
    reachedAt,
    steps: stairs(goal, start, at),
  }
}

/** The divisions of the last tier before the goal, or whole tiers when the goal is further than that. */
function stairs(goal: Goal, start: number, at: number): Step[] {
  const end = tierPoints(goal)
  const tiers = (end - start) / TIER_LP
  const labels = tiers === 1
    ? DIVISIONS.map((division, n) => (n === 0 ? `${tierName(TIERS[start / TIER_LP]!)} ${division}` : division))
    : TIERS.slice(start / TIER_LP, end / TIER_LP).map(tierName)
  const height = (end - start) / labels.length
  const on = at >= end ? labels.length : Math.max(0, Math.floor((at - start) / height))
  return [
    ...labels.map((label, n) => ({ label, filled: between((at - start) / height - n), standing: n === on })),
    { label: goal, filled: at >= end ? 1 : 0, standing: on === labels.length },
  ]
}

/** What someone says on their own road, spelled their way. Each one heads a part of the card. */
export interface Voice {
  readonly intro: string
  readonly best: string
  readonly games: string
  /** For the day they get there. */
  readonly made: string
}

/** His own words. `/donnie` is his alone, whatever `/road` does for everyone else. */
export const DONNIE_QUOTES: Voice = {
  intro: 'ego. aura. domian',
  best: 'its called impact',
  games: 'flow.',
  made: 'HE DID IT',
}

/** How close they are, in caster terms. It says where they stand, never what happens next. */
export function roadStage(toGo: number, voice: Voice | null = null): string {
  if (toGo === 0) return voice?.made ?? 'MADE IT'
  if (toGo <= 20) return 'MATCH POINT'
  if (toGo <= 50) return 'THE FINAL STRETCH'
  if (toGo <= 100) return 'ONE DIVISION LEFT'
  return 'THE CLIMB IS ON'
}

export interface SoloGame {
  readonly champion: string
  readonly win: boolean
  readonly kills: number
  readonly deaths: number
  readonly assists: number
  readonly score: number
  readonly startedAt: Date
}

export interface SoloForm {
  readonly games: number
  readonly wins: number
  /** Wins in a row right now. */
  readonly winStreak: number
  readonly bestStreak: number
  readonly mostPlayed: string | null
  /** The champion they play most of those they win more than they lose on. */
  readonly ally: { readonly champion: string; readonly wins: number; readonly losses: number } | null
  /** Their highest-scoring game. */
  readonly best: SoloGame | null
}

/** Fewer games than this on a champion is not a record worth naming. */
const ALLY_MIN_GAMES = 3

/** Takes every Solo/Duo game on record, oldest first. */
export function soloForm(games: readonly SoloGame[]): SoloForm {
  const results = games.map((game) => game.win)
  const champions = new Map<string, { champion: string; wins: number; losses: number }>()
  for (const { champion, win } of games) {
    const run = champions.get(champion) ?? { champion, wins: 0, losses: 0 }
    run[win ? 'wins' : 'losses'] += 1
    champions.set(champion, run)
  }
  const played = [...champions.values()].sort(
    (a, b) => b.wins + b.losses - (a.wins + a.losses) || b.wins - a.wins || a.champion.localeCompare(b.champion),
  )

  return {
    games: games.length,
    wins: results.filter(Boolean).length,
    winStreak: currentWinStreak(results),
    bestStreak: longestWinStreak(results),
    mostPlayed: played[0]?.champion ?? null,
    ally: played.find((run) => run.wins > run.losses && run.wins + run.losses >= ALLY_MIN_GAMES) ?? null,
    best: games.reduce<SoloGame | null>(
      (best, game) => (game.score > (best?.score ?? 0) ? game : best),
      null,
    ),
  }
}

/** Their numbers, each one with something to be proud of. The rest are left out. */
export function roadStats(form: SoloForm): { readonly value: string; readonly label: string }[] {
  const { games, wins, ally, bestStreak } = form
  return [
    ...(wins > 0
      ? [{ value: String(wins), label: wins * 2 >= games ? `wins in ${games}` : wins === 1 ? 'win' : 'wins' }]
      : []),
    ...(ally ? [{ value: `${ally.wins}–${ally.losses}`, label: `on ${championName(ally.champion)}` }] : []),
    ...(bestStreak >= 2 ? [{ value: String(bestStreak), label: 'best win streak' }] : []),
  ]
}

/** "4 wins in the last 5 · 2 in a row", or nothing to say. */
export function recentForm(games: readonly Pick<SoloGame, 'win'>[], winStreak: number): string {
  const wins = games.filter((game) => game.win).length
  return [
    wins > 0 ? `${wins} win${wins === 1 ? '' : 's'} in the last ${games.length}` : null,
    winStreak >= 2 ? `${winStreak} in a row` : null,
  ].filter((part) => part !== null).join(' · ')
}
