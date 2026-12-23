/**
 * How far a player is from Gold, and how he is playing on the way. Pure: no
 * Prisma, Discord or env imports.
 *
 * It only ever looks up the ladder: LP still to go, and LP gained. A week that
 * went the other way has no number here, the same as everywhere else.
 */
import { championName } from '../discord/render/tokens.ts'
import { currentWinStreak, longestWinStreak, rankLabel, type RankPosition } from './alertRules.ts'
import { ladderPoints, lpClimb } from './awardRules.ts'

export interface RankMoment extends RankPosition {
  readonly lp: number
  readonly capturedAt: Date
}

export interface RoadToGold {
  /** "Silver I" */
  readonly rank: string
  readonly lp: number
  /** LP still to go, or 0 once they are there. */
  readonly toGo: number
  /** How much of Silver is behind them, 0 to 1. */
  readonly progress: number
  /** LP gained since the first rank on record. Null when there is no gain to show. */
  readonly climbed: { readonly lp: number; readonly since: Date } | null
}

const START = ladderPoints({ tier: 'SILVER', division: 'IV' }, 0)!
const GOLD = ladderPoints({ tier: 'GOLD', division: 'IV' }, 0)!

/** Takes one queue's rank history, oldest first. Null with no rank to measure from. */
export function roadToGold(history: readonly RankMoment[]): RoadToGold | null {
  const [first, now] = [history[0], history.at(-1)]
  const points = now && ladderPoints(now, now.lp)
  if (!first || !now || points === null || points === undefined) return null

  const climb = lpClimb({ first: { position: first, lp: first.lp }, last: { position: now, lp: now.lp } })
  return {
    rank: rankLabel(now),
    lp: now.lp,
    toGo: Math.max(0, GOLD - points),
    progress: Math.min(1, Math.max(0, (points - START) / (GOLD - START))),
    climbed: climb === null ? null : { lp: climb, since: first.capturedAt },
  }
}

/** His own words, spelled his way. Each one heads a part of the card, so no emoji has to. */
export const DONNIE_QUOTES = {
  intro: 'ego. aura. domian',
  best: 'its called impact',
  games: 'flow.',
} as const

/** How close he is, in caster terms. It says where he stands, never what happens next. */
export function donnieStage(toGo: number): string {
  if (toGo === 0) return 'HE DID IT'
  if (toGo <= 20) return 'MATCH POINT'
  if (toGo <= 50) return 'THE FINAL STRETCH'
  if (toGo <= 100) return 'ONE DIVISION LEFT'
  return 'THE CLIMB IS ON'
}

export interface Step {
  readonly label: string
  /** How much of it is behind him, 0 to 1. */
  readonly filled: number
  readonly standing: boolean
}

const SILVER = ['Silver IV', 'III', 'II', 'I']

/** The climb as five steps, with him standing on one of them. From below Silver he starts at the first. */
export function goldSteps({ progress }: Pick<RoadToGold, 'progress'>): Step[] {
  const at = Math.floor(progress * SILVER.length)
  return [
    ...SILVER.map((label, n) => ({
      label, filled: Math.min(1, Math.max(0, progress * SILVER.length - n)), standing: n === at,
    })),
    { label: 'GOLD', filled: progress === 1 ? 1 : 0, standing: progress === 1 },
  ]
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
  /** The champion he plays most of those he wins more than he loses on. */
  readonly ally: { readonly champion: string; readonly wins: number; readonly losses: number } | null
  /** His highest-scoring game. */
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

/** His numbers, each one with something to be proud of. The rest are left out. */
export function donnieStats(form: SoloForm): { readonly value: string; readonly label: string }[] {
  const { games, wins, ally, bestStreak } = form
  return [
    ...(wins > 0
      ? [{ value: String(wins), label: wins * 2 >= games ? `wins in ${games}` : wins === 1 ? 'win' : 'wins' }]
      : []),
    ...(ally ? [{ value: `${ally.wins}–${ally.losses}`, label: `on ${championName(ally.champion)}` }] : []),
    ...(bestStreak >= 2 ? [{ value: String(bestStreak), label: 'best win streak' }] : []),
  ]
}

/** "4 wins in his last 5 · 2 in a row", or nothing to say. */
export function recentForm(games: readonly Pick<SoloGame, 'win'>[], winStreak: number): string {
  const wins = games.filter((game) => game.win).length
  return [
    wins > 0 ? `${wins} win${wins === 1 ? '' : 's'} in his last ${games.length}` : null,
    winStreak >= 2 ? `${winStreak} in a row` : null,
  ].filter((part) => part !== null).join(' · ')
}
