/**
 * How far a player is from Gold. Pure: no Prisma, Discord or env imports.
 *
 * It only ever looks up the ladder: LP still to go, and LP gained. A week that
 * went the other way has no number here, the same as everywhere else.
 */
import { rankLabel, type RankPosition } from './alertRules.ts'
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
