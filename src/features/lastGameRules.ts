/** What a player did best in one game. Pure: no database, no Discord. */
import { lobbyStats, objectiveTakedowns, percentileOf } from '../matches/scoreLeague.ts'
import { isRiftQueue } from '../matches/squad.ts'
import type { MatchSummary } from '../riot/schemas.ts'

export interface StandoutNumber {
  readonly value: string
  /** What the number counts: "of the damage". */
  readonly label: string
  /** The same thing as the end of a sentence about them: "did 38% of the damage". */
  readonly did: string
}

const percent = (value: number): string => `${Math.round(value * 100)}%`
const whole = (value: number): string => String(value)

/**
 * The numbers that beat the most of the lobby, best first. The other nine are
 * only counted against, never named. A number of zero is never a standout.
 */
export function standoutNumbers(match: MatchSummary, puuid: string, count = 2): StandoutNumber[] {
  const stats = lobbyStats(match)
  // Farm, vision and objectives are part of the Rift. In ARAM they say nothing about anyone.
  const rift = isRiftQueue(match.info.queueId)
  const lobby = match.info.participants.map((player) => {
    const line = stats.get(player.puuid)!
    return {
      puuid: player.puuid,
      values: [
        line.damageShare,
        // With one or two teammates everyone is in on everything.
        player.playerSubteamId ? 0 : line.killParticipation,
        rift ? line.csPerMinute : 0,
        rift ? player.visionScore : 0,
        rift ? (player.challenges?.soloKills ?? 0) : 0,
        rift ? objectiveTakedowns(player) : 0,
      ],
    }
  })
  const mine = lobby.find((player) => player.puuid === puuid)?.values
  if (!mine) return []

  const one = (n: number, word: string): string => (n === 1 ? word : `${word}s`)
  const standout = (value: string, label: string, verb: string): StandoutNumber => ({
    value, label, did: `${verb} ${value} ${label}`,
  })
  const shown: ((value: number) => StandoutNumber)[] = [
    (value) => standout(percent(value), 'of the damage', 'did'),
    (value) => standout(percent(value), 'of the kills', 'was in on'),
    (value) => standout(value.toFixed(1), 'CS a minute', 'farmed'),
    (value) => standout(whole(value), 'vision score', 'reached'),
    (value) => standout(whole(value), one(value, 'solo kill'), 'got'),
    (value) => standout(whole(value), one(value, 'objective'), 'helped take'),
  ]
  return mine
    .map((value, n) => ({ value, n, beat: percentileOf(value, lobby.map((player) => player.values[n]!)) }))
    .filter(({ value }) => value > 0)
    .sort((a, b) => b.beat - a.beat || a.n - b.n)
    .slice(0, count)
    .map(({ value, n }) => shown[n]!(value))
}
