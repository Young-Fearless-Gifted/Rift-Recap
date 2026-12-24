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
  DAMAGE_DEALER: { emoji: '🔥', label: 'Big Damage', stat: 'damageShare', color: '#ff7f27' },
  VISION_KING: { emoji: '👁', label: 'Vision King', stat: 'visionScore', color: '#c8bfe7' },
  FRONTLINE: { emoji: '🛡', label: 'Frontline', stat: 'tankiness', color: '#c3c3c3' },
  OBJECTIVE_HUNTER: { emoji: '🎯', label: 'Map Control', stat: 'objectives', color: '#b5e61d' },
  PLAYMAKER: { emoji: '🤝', label: 'In the Fight', stat: 'killParticipation', color: '#99d9ea' },
  FARM_LORD: { emoji: '💰', label: 'Clean Farm', stat: 'csPerMinute', color: '#ffffff' },
} as const satisfies Record<string, { emoji: string; label: string; stat: BadgeStat; color: string }>

export type BadgeKey = keyof typeof BADGES

export const MVP = { emoji: '👑', label: 'MVP', color: '#fff200' } as const

/** The number a badge was given for: "31% of the damage". */
export function badgeLine(
  badge: BadgeKey,
  row: {
    readonly damageShare: number
    readonly visionScore: number
    readonly damageTaken: number
    readonly objectiveTakedowns: number
    readonly killParticipation: number
    readonly csPerMinute: number
  },
): string {
  const percent = (value: number): string => `${Math.round(value * 100)}%`
  switch (badge) {
    case 'DAMAGE_DEALER':
      return `${percent(row.damageShare)} of the damage`
    case 'VISION_KING':
      return `${row.visionScore} vision score`
    case 'FRONTLINE':
      return `${Math.round(row.damageTaken / 1_000)}k damage soaked`
    case 'OBJECTIVE_HUNTER':
      return `${row.objectiveTakedowns} objective${row.objectiveTakedowns === 1 ? '' : 's'}`
    case 'PLAYMAKER':
      return `${percent(row.killParticipation)} of the kills`
    case 'FARM_LORD':
      return `${row.csPerMinute.toFixed(1)} CS a minute`
  }
}

export const BADGE_KEYS = Object.keys(BADGES) as readonly BadgeKey[]

export interface SquadMember {
  readonly puuid: string
  readonly score: number
  readonly badgeStats: Record<BadgeStat, number>
}

/**
 * Badge stat values for one participant, within their own game. Off the Rift
 * there is no vision, farm or objective worth a badge, and in Arena's teams of
 * two or three everyone is in on every kill, so those are zero.
 */
export function badgeStatsOf(
  participant: MatchParticipant,
  killParticipation: number,
  csPerMinute: number,
  damageShare: number,
  rift = true,
): Record<BadgeStat, number> {
  return {
    damageShare,
    visionScore: rift ? participant.visionScore : 0,
    tankiness: participant.totalDamageTaken + participant.damageSelfMitigated,
    // Herald lives in Riot's `challenges` block, which we avoid relying on.
    objectives: rift ? participant.dragonKills + participant.baronKills + participant.turretTakedowns : 0,
    killParticipation: participant.playerSubteamId ? 0 : killParticipation,
    csPerMinute: rift ? csPerMinute : 0,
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
      // Rank within the squad, not a ratio to the best value: a stat where
      // everyone is level makes nobody a leader.
      const standing = percentileOf(member.badgeStats[stat], values)
      // Neither a zero nor the least of anyone's is worth a badge.
      if (member.badgeStats[stat] <= 0 || standing === 0) continue
      claims.push({ puuid: member.puuid, badge, standing, lead })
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
