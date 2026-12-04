import { describe, expect, it } from 'vitest'
import {
  SESSION_GAP_MS,
  carryOfTheNight,
  isDueForRecap,
  joinsSession,
  rankSessionStats,
} from '../src/sessions/sessionRules.ts'

const at = (minutes: number): Date => new Date(Date.UTC(2026, 11, 3, 20, 0) + minutes * 60_000)

const stat = (
  puuid: string,
  avgScore: number,
  games = 1,
  extra: Partial<{ wins: number; mvps: number }> = {},
) => ({ puuid, avgScore, games, wins: extra.wins ?? games, mvps: extra.mvps ?? 0 })

describe('session grouping', () => {
  it('uses a 30 minute gap', () => {
    expect(SESSION_GAP_MS).toBe(30 * 60_000)
  })

  it('joins a game played soon after the last one', () => {
    expect(joinsSession(at(0), at(20))).toBe(true)
  })

  it('joins a game exactly on the gap', () => {
    expect(joinsSession(at(0), at(30))).toBe(true)
  })

  it('starts a new session past the gap', () => {
    expect(joinsSession(at(0), at(31))).toBe(false)
  })

  it('joins a backfilled game that lands just before the session', () => {
    expect(joinsSession(at(30), at(10))).toBe(true)
  })

  it('is due for a recap once the gap has passed with no game', () => {
    expect(isDueForRecap(at(0), at(29).getTime())).toBe(false)
    expect(isDueForRecap(at(0), at(30).getTime())).toBe(true)
  })
})

describe('carry of the night', () => {
  it('picks the best average', () => {
    const carry = carryOfTheNight([stat('a', 6.1, 3), stat('b', 7.4, 3), stat('c', 5.0, 3)])
    expect(carry?.puuid).toBe('b')
  })

  it('breaks a tie toward whoever played more of the night', () => {
    const carry = carryOfTheNight([stat('one-off', 7, 1), stat('all-night', 7, 6)])
    expect(carry?.puuid).toBe('all-night')
  })

  it('is null for an empty session rather than inventing a winner', () => {
    expect(carryOfTheNight([])).toBeNull()
  })

  it('keeps the caller fields through the sort', () => {
    const ranked = rankSessionStats([
      { ...stat('a', 6), gameName: 'Ashe' },
      { ...stat('b', 8), gameName: 'Bard' },
    ])
    expect(ranked.map((row) => row.gameName)).toEqual(['Bard', 'Ashe'])
  })
})
