/**
 * Pure squad rules — no database, no Discord, no environment. Kept separate so
 * they can be tested without a live connection.
 */
import type { MatchParticipant } from '../riot/schemas.ts'
import { objectiveTakedowns, type ScoredPlayer } from './scoreLeague.ts'

/** Queues the bot tracks. Everything else is skipped. */
export const TRACKED_QUEUE_IDS = {
  RANKED_SOLO: 420,
  RANKED_FLEX: 440,
  /**
   * Ranked 5s — Riot's premade-only queue, `RANKED_PREMADE_5x5`, on its own LP
   * ladder. It is absent from Riot's published `queues.json`; the id is taken
   * from live match-v5 and league-v4 responses.
   */
  RANKED_5S: 710,
} as const

/** A squad is 2+ linked members of one server on the same team. */
export const MIN_SQUAD_SIZE = 2
export const FULL_SQUAD_SIZE = 5

/**
 * Only games this recent get a report. Without it, backfilling history would
 * fire a report for every old game at once.
 */
export const POST_FRESHNESS_MS = 3 * 60 * 60 * 1_000

export function isFreshEnoughToPost(startedAt: Date, now: number = Date.now()): boolean {
  return now - startedAt.getTime() < POST_FRESHNESS_MS
}

const percent = (value: number): string => `${Math.round(value * 100)}%`

/**
 * Why the MVP got it, as one stat from their strongest scoring category.
 *
 * The report used to say "went 3/2/8", which could sit right above an 11/3/2
 * teammate and read as the bot getting it wrong. The category comes from the
 * same breakdown `/rate` shows, and within it the stat the player stood
 * highest on against their role. Null when there is nothing to say, and the
 * caller falls back to the KDA.
 */
export function mvpReason(scored: ScoredPlayer, participant: MatchParticipant): string | null {
  const { breakdown, roleAdjusted: standing, stats } = scored
  const strongest = (['combat', 'economy', 'vision', 'objectives', 'utility'] as const)
    .flatMap((category) => {
      const value = breakdown[category]
      return value === undefined ? [] : [{ category, value }]
    })
    .sort((a, b) => b.value - a.value)[0]

  switch (strongest?.category) {
    case 'combat': {
      const stat = (['damageShare', 'killParticipation', 'kda'] as const).reduce((best, next) =>
        standing[next] > standing[best] ? next : best,
      )
      if (stat === 'damageShare') return `${percent(stats.damageShare)} of team damage`
      if (stat === 'killParticipation') return `${percent(stats.killParticipation)} kill participation`
      return `${stats.kda.toFixed(2)} KDA`
    }
    case 'economy':
      return standing.goldPerMinute > standing.csPerMinute
        ? `${Math.round(stats.goldPerMinute)} gold/min`
        : `${stats.csPerMinute.toFixed(1)} CS/m`
    case 'vision':
      return `${participant.visionScore} vision score`
    case 'objectives': {
      const takedowns = objectiveTakedowns(participant)
      return takedowns > 0 ? `${takedowns} objective takedown${takedowns === 1 ? '' : 's'}` : null
    }
    case 'utility': {
      const support =
        (participant.totalHealsOnTeammates ?? 0) + (participant.totalDamageShieldedOnTeammates ?? 0)
      if (support >= 1_000) return `${(support / 1_000).toFixed(1)}k healing and shielding`
      const cc = Math.round(participant.timeCCingOthers ?? 0)
      return cc > 0 ? `${cc}s of crowd control` : null
    }
    default:
      return null
  }
}
