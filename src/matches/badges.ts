import type { MatchParticipant } from '../riot/schemas.ts'
import { creepScore, percentileOf } from './scoreLeague.ts'

/**
 * Every badge is positive. There is no badge for the lowest anything — Riot's
 * policy bans shaming players on any performance metric.
 *
 * Badges draw on a slightly wider stat set than the score does: Frontline and
 * Objective Control reward things the scoring formula deliberately ignores.
 */
export type BadgeStat =
  | 'damageShare'
  | 'visionScore'
  | 'tankiness'
  | 'objectives'
  | 'killParticipation'
  | 'csPerMinute'

export const BADGES = {
  DAMAGE_DEALER: { emoji: '🔥', label: 'Big Damage', stat: 'damageShare' },
  VISION_KING: { emoji: '👁', label: 'Vision Control', stat: 'visionScore' },
  FRONTLINE: { emoji: '🛡', label: 'Frontline', stat: 'tankiness' },
  OBJECTIVE_HUNTER: { emoji: '🎯', label: 'Objective Control', stat: 'objectives' },
  PLAYMAKER: { emoji: '🤝', label: 'In the Fight', stat: 'killParticipation' },
  FARM_LORD: { emoji: '💰', label: 'Clean Farm', stat: 'csPerMinute' },
} as const satisfies Record<string, { emoji: string; label: string; stat: BadgeStat }>

export type BadgeKey = keyof typeof BADGES

export const MVP = { emoji: '👑', label: 'MVP' } as const

export const BADGE_KEYS = Object.keys(BADGES) as readonly BadgeKey[]

export interface SquadMember {
  readonly puuid: string
  readonly score: number
  readonly badgeStats: Record<BadgeStat, number>
}

/** Badge stat values for one participant, within their own game. */
export function badgeStatsOf(
  participant: MatchParticipant,
  killParticipation: number,
  csPerMinute: number,
  damageShare: number,
): Record<BadgeStat, number> {
  return {
    damageShare,
    visionScore: participant.visionScore,
    tankiness: participant.totalDamageTaken + participant.damageSelfMitigated,
    // Herald lives in Riot's `challenges` block, which we avoid relying on.
    objectives: participant.dragonKills + participant.baronKills + participant.turretTakedowns,
    killParticipation,
    csPerMinute,
  }
}

/**
 * Highest squad score takes MVP; every other player gets the badge for the stat
 * where they stand highest within the squad, so nobody's placement is called out.
 *
 * A badge is handed out at most once, and where a player leads in two stats they
 * get the one with the bigger lead over the rest of the squad.
 */
export function assignBadges(squad: readonly SquadMember[]): Map<string, BadgeKey> {
  const assigned = new Map<string, BadgeKey>()
  // A squad of one has nobody to compare against, so no badges are earned.
  if (squad.length < 2) return assigned

  const mvp = [...squad].sort((a, b) => b.score - a.score)[0]
  const contenders = squad.filter((member) => member.puuid !== mvp?.puuid)

  interface Claim {
    puuid: string
    badge: BadgeKey
    standing: number
    lead: number
  }

  const claims: Claim[] = []
  for (const badge of BADGE_KEYS) {
    const stat = BADGES[badge].stat
    const values = squad.map((member) => member.badgeStats[stat])
    const best = Math.max(...values)
    const rest = values.filter((value) => value !== best)
    const second = rest.length > 0 ? Math.max(...rest) : best
    const lead = best > 0 ? (best - second) / best : 0

    for (const member of contenders) {
      claims.push({
        puuid: member.puuid,
        badge,
        // Rank within the squad, not a ratio to the best value: a stat where
        // everyone is level makes nobody a leader.
        standing: percentileOf(member.badgeStats[stat], values),
        lead,
      })
    }
  }

  claims.sort((a, b) => b.standing - a.standing || b.lead - a.lead)

  const takenBadges = new Set<BadgeKey>()
  for (const claim of claims) {
    if (assigned.has(claim.puuid) || takenBadges.has(claim.badge)) continue
    assigned.set(claim.puuid, claim.badge)
    takenBadges.add(claim.badge)
  }

  return assigned
}

/** The squad member with the highest score, or none when the squad is one player. */
export function findMvp(squad: readonly SquadMember[]): string | null {
  if (squad.length < 2) return null
  return [...squad].sort((a, b) => b.score - a.score)[0]?.puuid ?? null
}
