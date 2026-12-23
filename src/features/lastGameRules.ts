/** What a player did best in one game. Pure: no database, no Discord. */
import { lobbyStats, objectiveTakedowns, percentileOf } from '../matches/scoreLeague.ts'
import type { MatchSummary } from '../riot/schemas.ts'

export interface StandoutNumber {
  readonly value: string
  /** What the number counts: "of the damage". */
  readonly label: string
}

const percent = (value: number): string => `${Math.round(value * 100)}%`
const whole = (value: number): string => String(value)

/**
 * The numbers that beat the most of the lobby, best first. The other nine are
 * only counted against, never named. A number of zero is never a standout.
 */
export function standoutNumbers(match: MatchSummary, puuid: string, count = 2): StandoutNumber[] {
  const stats = lobbyStats(match)
  const lobby = match.info.participants.map((player) => {
    const line = stats.get(player.puuid)!
    return {
      puuid: player.puuid,
      values: [
        line.damageShare,
        line.killParticipation,
        line.csPerMinute,
        player.visionScore,
        player.challenges?.soloKills ?? 0,
        objectiveTakedowns(player),
      ],
    }
  })
  const mine = lobby.find((player) => player.puuid === puuid)?.values
  if (!mine) return []

  const one = (n: number, word: string): string => (n === 1 ? word : `${word}s`)
  const shown: ((value: number) => StandoutNumber)[] = [
    (value) => ({ value: percent(value), label: 'of the damage' }),
    (value) => ({ value: percent(value), label: 'of the kills' }),
    (value) => ({ value: value.toFixed(1), label: 'CS a minute' }),
    (value) => ({ value: whole(value), label: 'vision score' }),
    (value) => ({ value: whole(value), label: one(value, 'solo kill') }),
    (value) => ({ value: whole(value), label: one(value, 'objective') }),
  ]
  return mine
    .map((value, n) => ({ value, n, beat: percentileOf(value, lobby.map((player) => player.values[n]!)) }))
    .filter(({ value }) => value > 0)
    .sort((a, b) => b.beat - a.beat || a.n - b.n)
    .slice(0, count)
    .map(({ value, n }) => shown[n]!(value))
}
