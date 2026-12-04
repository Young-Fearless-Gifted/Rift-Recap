import type { ScoredStat } from './scoreLeague.ts'

/**
 * Every badge is positive. There is no badge for the lowest anything — Riot's
 * policy bans shaming players on any performance metric.
 */
export const BADGES = {
  MVP: { emoji: '👑', label: 'MVP', stat: null },
  DAMAGE_DEALER: { emoji: '🔥', label: 'Damage Dealer', stat: 'damageShare' },
  VISION_KING: { emoji: '👁', label: 'Vision King', stat: 'visionPerMinute' },
  FRONTLINE: { emoji: '🛡', label: 'Frontline', stat: null },
  OBJECTIVE_HUNTER: { emoji: '🎯', label: 'Objective Hunter', stat: null },
  PLAYMAKER: { emoji: '🤝', label: 'Playmaker', stat: 'killParticipation' },
  FARM_LORD: { emoji: '💰', label: 'Farm Lord', stat: 'csPerMinute' },
} as const satisfies Record<string, { emoji: string; label: string; stat: ScoredStat | null }>

export type BadgeKey = keyof typeof BADGES

/**
 * Highest squad score takes MVP; every other player gets the badge for the stat
 * where they rank highest within the squad, so nobody's placement is called out.
 * Ties go to the stat with the bigger lead.
 */
export function assignBadges(_squad: unknown): Map<string, BadgeKey> {
  throw new Error('assignBadges not implemented — M3')
}
