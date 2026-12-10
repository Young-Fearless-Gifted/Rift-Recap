import type { MatchParticipant, MatchSummary } from '../riot/schemas.ts'

export type Role = 'TOP' | 'JUNGLE' | 'MIDDLE' | 'BOTTOM' | 'UTILITY'

export type ScoredStat =
  | 'killParticipation'
  | 'kda'
  | 'damageShare'
  | 'csPerMinute'
  | 'goldPerMinute'
  | 'visionPerMinute'

export const SCORED_STATS: readonly ScoredStat[] = [
  'killParticipation',
  'kda',
  'damageShare',
  'csPerMinute',
  'goldPerMinute',
  'visionPerMinute',
]

/**
 * Rows are stats, columns are roles.
 *
 * Validated 2026-12-03 against ten real tracked performances: the scores these
 * produced matched how those games actually felt, so they are no longer the
 * design doc's untested starting values.
 *
 * `tests/scoreLeague.test.ts` pins this table. Changing a number here fails that
 * test on purpose — re-validate with `npm run rescore`, which rebuilds every
 * stored game's score from `matches.raw` without touching Riot.
 */
export const ROLE_WEIGHTS: Record<ScoredStat, Record<Role, number>> = {
  killParticipation: { TOP: 1, JUNGLE: 2, MIDDLE: 1.5, BOTTOM: 1.5, UTILITY: 2 },
  kda: { TOP: 1.5, JUNGLE: 1.5, MIDDLE: 1.5, BOTTOM: 1.5, UTILITY: 1.5 },
  damageShare: { TOP: 1.5, JUNGLE: 1, MIDDLE: 2, BOTTOM: 2, UTILITY: 0.5 },
  csPerMinute: { TOP: 1.5, JUNGLE: 0.5, MIDDLE: 1.5, BOTTOM: 2, UTILITY: 0 },
  goldPerMinute: { TOP: 1, JUNGLE: 1, MIDDLE: 1, BOTTOM: 1, UTILITY: 0.5 },
  visionPerMinute: { TOP: 0.5, JUNGLE: 1, MIDDLE: 0.5, BOTTOM: 0.5, UTILITY: 2 },
}

/** The 25th, 50th and 75th percentile of a role's distribution for one stat. */
export type Knots = readonly [number, number, number]

/**
 * Where a role's percentiles actually sit: the 25th, 50th and 75th of the
 * lobby percentiles a player in that role reaches on a stat, with no regard
 * to how well they played.
 *
 * Supports land near 0.94 on vision and 0.06 on CS simply by being supports;
 * bot laners near 0.78 on CS and gold. Scoring the raw lobby percentile
 * therefore scored the *role*, and it showed: across every stored game,
 * supports averaged 6.28 and top laners 4.87 — a point and a half of spread
 * that nobody earned.
 *
 * `againstRole` bends each percentile through these knots, so a stat
 * measures a player against others doing their job: a support is scored on
 * warding better than supports ward, not on warding more than the mid laner.
 *
 * Three knots rather than one, because getting this wrong is easy and the
 * attempts are instructive. Centring on the *mean* moved top laners not at
 * all — their distributions are skewed, so most sat below their own average
 * and were pushed under 0.5 together. Centring on the median fixed that but
 * left supports half a point clear, because their distributions are also
 * squeezed: nearly every support is at the top of the lobby for vision, so
 * a median alone cannot tell a good one from an ordinary one. Quartiles
 * handle both. Role spread: 1.41 raw, 0.62 on medians, 0.13 on quartiles.
 *
 * Measured from 39 real lobbies, 78 players per role, by
 * `scripts/roleBaselines.ts`. Constants, not computed per run: a score has
 * to mean the same thing this week as last, and a table that drifted with
 * the dataset would silently re-rate games already posted. A test pins it.
 */
export const ROLE_BASELINES: Record<ScoredStat, Record<Role, Knots>> = {
  killParticipation: {
    TOP: [0.07, 0.22, 0.56],
    JUNGLE: [0.33, 0.67, 0.78],
    MIDDLE: [0.22, 0.50, 0.72],
    BOTTOM: [0.29, 0.44, 0.67],
    UTILITY: [0.33, 0.67, 0.89],
  },
  kda: {
    TOP: [0.11, 0.22, 0.60],
    JUNGLE: [0.33, 0.56, 0.78],
    MIDDLE: [0.33, 0.56, 0.78],
    BOTTOM: [0.22, 0.44, 0.78],
    UTILITY: [0.22, 0.58, 0.89],
  },
  damageShare: {
    TOP: [0.44, 0.67, 0.78],
    JUNGLE: [0.22, 0.33, 0.56],
    MIDDLE: [0.56, 0.67, 0.89],
    BOTTOM: [0.44, 0.67, 0.89],
    UTILITY: [0.00, 0.11, 0.31],
  },
  csPerMinute: {
    TOP: [0.33, 0.56, 0.78],
    JUNGLE: [0.33, 0.44, 0.78],
    MIDDLE: [0.44, 0.56, 0.78],
    BOTTOM: [0.56, 0.78, 0.89],
    UTILITY: [0.00, 0.06, 0.11],
  },
  goldPerMinute: {
    TOP: [0.33, 0.56, 0.78],
    JUNGLE: [0.44, 0.67, 0.78],
    MIDDLE: [0.33, 0.44, 0.67],
    BOTTOM: [0.56, 0.78, 1.00],
    UTILITY: [0.00, 0.11, 0.11],
  },
  visionPerMinute: {
    TOP: [0.22, 0.50, 0.67],
    JUNGLE: [0.33, 0.56, 0.76],
    MIDDLE: [0.11, 0.28, 0.54],
    BOTTOM: [0.11, 0.28, 0.44],
    UTILITY: [0.89, 0.94, 1.00],
  },
}

/**
 * Bend a lobby percentile onto where that role's players actually sit.
 *
 * Piecewise linear through (0,0), (q1,0.25), (q2,0.5), (q3,0.75), (1,1). A
 * player exactly at their role's median comes out at 0.5, and each quarter
 * of the role's own distribution is stretched to fill a quarter of the
 * output.
 *
 * The stretching is the point. A support has barely a tenth of raw headroom
 * above a 0.94 vision median, so without it, warding brilliantly and warding
 * adequately are the same number. Afterwards they are 1.0 and 0.5.
 */
export function againstRole(percentile: number, knots: Knots): number {
  const xs = [0, knots[0], knots[1], knots[2], 1]
  const ys = [0, 0.25, 0.5, 0.75, 1]
  const p = Math.min(1, Math.max(0, percentile))

  for (let i = 0; i < xs.length - 1; i += 1) {
    const lo = xs[i] ?? 0
    const hi = xs[i + 1] ?? 1
    if (p > hi) continue

    const span = hi - lo
    // A flat segment means the role piles up on one value — nothing to
    // interpolate, so take the top of the segment.
    if (span <= 0) return ys[i + 1] ?? 1
    return (ys[i] ?? 0) + ((p - lo) / span) * ((ys[i + 1] ?? 1) - (ys[i] ?? 0))
  }
  return 1
}

/** Games shorter than this are remakes; per-minute stats are meaningless. */
export const REMAKE_THRESHOLD_S = 300

/** Raw values for one player, before any comparison. */
export type StatLine = Record<ScoredStat, number>

/** A player's percentile (0–1) for each stat, measured against all 10 in the lobby. */
export type Percentiles = Record<ScoredStat, number>

export interface ScoredPlayer {
  readonly puuid: string
  readonly role: Role | null
  readonly stats: StatLine
  /** Raw standing in the lobby, all ten players. Kept for inspection. */
  readonly percentiles: Percentiles
  /** The same standing re-centred on the role's baseline. This is what scores. */
  readonly roleAdjusted: Percentiles
  readonly score: number
}

export function parseRole(teamPosition: string): Role | null {
  switch (teamPosition) {
    case 'TOP':
    case 'JUNGLE':
    case 'MIDDLE':
    case 'BOTTOM':
    case 'UTILITY':
      return teamPosition
    default:
      return null
  }
}

export const creepScore = (p: MatchParticipant): number =>
  p.totalMinionsKilled + p.neutralMinionsKilled

/**
 * Fraction of the lobby a value beats, ties split evenly. With ten distinct
 * values the best is 1 and the worst is 0.
 */
export function percentileOf(value: number, all: readonly number[]): number {
  if (all.length <= 1) return 0.5

  let below = 0
  let equal = 0
  for (const other of all) {
    if (other < value) below++
    else if (other === value) equal++
  }
  // `equal` counts the player themselves, which is not competition.
  return (below + (equal - 1) / 2) / (all.length - 1)
}

/** Raw stat values for every participant, keyed by puuid. */
export function lobbyStats(match: MatchSummary): Map<string, StatLine> {
  const minutes = Math.max(match.info.gameDuration, 1) / 60

  const teamKills = new Map<number, number>()
  const teamDamage = new Map<number, number>()
  for (const p of match.info.participants) {
    teamKills.set(p.teamId, (teamKills.get(p.teamId) ?? 0) + p.kills)
    teamDamage.set(p.teamId, (teamDamage.get(p.teamId) ?? 0) + p.totalDamageDealtToChampions)
  }

  const stats = new Map<string, StatLine>()
  for (const p of match.info.participants) {
    const kills = teamKills.get(p.teamId) ?? 0
    const damage = teamDamage.get(p.teamId) ?? 0

    stats.set(p.puuid, {
      // Computed from team totals rather than read from Riot's `challenges`
      // block, which is reshuffled between patches.
      killParticipation: kills > 0 ? (p.kills + p.assists) / kills : 0,
      kda: (p.kills + p.assists) / Math.max(1, p.deaths),
      damageShare: damage > 0 ? p.totalDamageDealtToChampions / damage : 0,
      csPerMinute: creepScore(p) / minutes,
      goldPerMinute: p.goldEarned / minutes,
      visionPerMinute: p.visionScore / minutes,
    })
  }
  return stats
}

/**
 * score = 10 · Σ(w_role,i · p_i) / Σ(w_role,i)
 *
 * This is a performance score for ONE game. It is never a player rating, MMR or Elo.
 */
export function scoreFromPercentiles(percentiles: Percentiles, role: Role | null): number {
  let weighted = 0
  let total = 0

  for (const stat of SCORED_STATS) {
    // An unknown role (remake, missing teamPosition) weights everything equally.
    const weight = role ? ROLE_WEIGHTS[stat][role] : 1
    weighted += weight * percentiles[stat]
    total += weight
  }

  if (total === 0) return 0
  return Math.min(10, Math.max(0, (10 * weighted) / total))
}

/** Score every player in the lobby against the whole lobby. */
export function scoreLobby(match: MatchSummary): Map<string, ScoredPlayer> {
  const stats = lobbyStats(match)

  const columns = {} as Record<ScoredStat, number[]>
  for (const stat of SCORED_STATS) {
    columns[stat] = [...stats.values()].map((line) => line[stat])
  }

  const scored = new Map<string, ScoredPlayer>()
  for (const participant of match.info.participants) {
    const line = stats.get(participant.puuid)
    if (!line) continue

    const percentiles = {} as Percentiles
    for (const stat of SCORED_STATS) {
      percentiles[stat] = percentileOf(line[stat], columns[stat])
    }

    const role = parseRole(participant.teamPosition)

    // An unknown role has no baseline to compare against, so it keeps its raw
    // lobby standing rather than being measured against someone else's job.
    const roleAdjusted = {} as Percentiles
    for (const stat of SCORED_STATS) {
      roleAdjusted[stat] = role
        ? againstRole(percentiles[stat], ROLE_BASELINES[stat][role])
        : percentiles[stat]
    }

    scored.set(participant.puuid, {
      puuid: participant.puuid,
      role,
      stats: line,
      percentiles,
      roleAdjusted,
      score: scoreFromPercentiles(roleAdjusted, role),
    })
  }
  return scored
}
