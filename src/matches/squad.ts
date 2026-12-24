/**
 * Pure squad rules — no database, no Discord, no environment. Kept separate so
 * they can be tested without a live connection.
 */
import { sideOf, type MatchParticipant } from '../riot/schemas.ts'

/** Ranked queues. Every game in these is kept, and only these count toward stats. */
export const RANKED_QUEUE_IDS = {
  RANKED_SOLO: 420,
  RANKED_FLEX: 440,
  /**
   * Ranked 5s — Riot's premade-only queue, `RANKED_PREMADE_5x5`, on its own LP
   * ladder. It is absent from Riot's published `queues.json`; the id is taken
   * from live match-v5 and league-v4 responses.
   */
  RANKED_5S: 710,
} as const

const RANKED: readonly number[] = Object.values(RANKED_QUEUE_IDS)

/** Summoner's Rift with the usual rules: draft, blind, Swiftplay, Quickplay and Clash. */
const NORMAL_RIFT: readonly number[] = [400, 430, 480, 490, 700]

/**
 * Not worth a report whoever is in them: custom lobbies, the tutorial, games
 * against bots, and Swarm.
 */
const LEFT_OUT: readonly number[] = [
  0, 830, 840, 850, 870, 880, 890, 950, 960, 1810, 1820, 1830, 1840, 2000, 2010, 2020,
]

export const isRankedQueue = (queueId: number): boolean => RANKED.includes(queueId)

/**
 * A normal game, ARAM, Arena or whatever mode is on this month, kept only when
 * friends played it together. It gets a report, a recap and a place in the list
 * of latest games, and nothing else: no record, milestone, MVP count, duo or
 * award comes from one. A mode Riot adds tomorrow is in without a code change.
 */
export const isFriendsQueue = (queueId: number): boolean => !isRankedQueue(queueId) && !LEFT_OUT.includes(queueId)

/** Whether a game had lanes and a jungle. Without them there are no roles, and kills come cheap. */
export const isRiftQueue = (queueId: number): boolean => isRankedQueue(queueId) || NORMAL_RIFT.includes(queueId)

/** The `match` filter every stat needs. Leave it off only to list or report games. */
export const RANKED_GAME = { game: 'LOL' as const, queueId: { in: [...RANKED] } }

/** Whether two or more linked members of one server were on the same team. */
export function playedTogether(
  participants: readonly Pick<MatchParticipant, 'puuid' | 'teamId' | 'playerSubteamId'>[],
  memberships: readonly { readonly guildId: string; readonly puuid: string }[],
): boolean {
  const teamOf = new Map(participants.map((player) => [player.puuid, sideOf(player)]))
  const sizes = new Map<string, number>()
  for (const { guildId, puuid } of memberships) {
    if (!teamOf.has(puuid)) continue
    const side = `${guildId}|${teamOf.get(puuid)}`
    sizes.set(side, (sizes.get(side) ?? 0) + 1)
  }
  return [...sizes.values()].some((size) => size >= MIN_SQUAD_SIZE)
}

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

/** What a group of friends on one team is called. */
export const stackName = (size: number): string =>
  size >= FULL_SQUAD_SIZE ? 'Five-stack' : size === 4 ? 'Four-stack' : size === 3 ? 'Trio' : 'Duo'

/**
 * What a report on them is headed. Ranked 5s is premade-only, so five friends
 * there is the queue's entry requirement rather than something they pulled off.
 */
export const squadHeading = (size: number, queueId: number): string =>
  size >= FULL_SQUAD_SIZE && queueId === RANKED_QUEUE_IDS.RANKED_5S ? 'THE FIVE' : stackName(size).toUpperCase()
