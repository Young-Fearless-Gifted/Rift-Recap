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
  readonly percentiles: Percentiles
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
    scored.set(participant.puuid, {
      puuid: participant.puuid,
      role,
      stats: line,
      percentiles,
      score: scoreFromPercentiles(percentiles, role),
    })
  }
  return scored
}
