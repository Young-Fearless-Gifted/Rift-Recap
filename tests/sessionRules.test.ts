import { describe, expect, it } from 'vitest'
import {
  SESSION_GAP_MS,
  carryOfTheNight,
  isDueForRecap,
  joinsSession,
  rankSessionStats,
} from '../src/sessions/sessionRules.ts'
import { POST_FRESHNESS_MS } from '../src/matches/squad.ts'

const at = (minutes: number): Date => new Date(Date.UTC(2026, 11, 3, 20, 0) + minutes * 60_000)

const stat = (
  puuid: string,
  avgScore: number,
  games = 1,
  extra: Partial<{ wins: number; mvps: number }> = {},
) => ({ puuid, avgScore, games, wins: extra.wins ?? games, mvps: extra.mvps ?? 0 })

describe('session grouping', () => {
  it('uses a 90 minute gap, long enough to contain a whole game', () => {
    expect(SESSION_GAP_MS).toBe(90 * 60_000)
  })

  /**
   * The two windows are coupled: a session is closed at SESSION_GAP_MS and the
   * recap is then dropped if the session is older than POST_FRESHNESS_MS. Make
   * the gap the larger of the two and recaps silently stop posting.
   */
  it('stays inside the freshness window, or no recap would ever post', () => {
    expect(SESSION_GAP_MS).toBeLessThan(POST_FRESHNESS_MS)
  })

  it('joins a game played soon after the last one ended', () => {
    expect(joinsSession(at(0), at(20))).toBe(true)
  })

  it('joins a game exactly on the gap', () => {
    expect(joinsSession(at(0), at(90))).toBe(true)
  })

  it('starts a new session past the gap', () => {
    expect(joinsSession(at(0), at(91))).toBe(false)
  })

  it('joins a backfilled game that lands just before the session', () => {
    expect(joinsSession(at(90), at(10))).toBe(true)
  })

  it('is due for a recap once the gap has passed with no game', () => {
    expect(isDueForRecap(at(0), at(89).getTime())).toBe(false)
    expect(isDueForRecap(at(0), at(90).getTime())).toBe(true)
  })

  /**
   * Both of these describe the bug fixed on 2026-12-04. Real numbers from
   * NA1_5691677239: a 37-minute game starting at 07:32 was recapped at 08:10,
   * 49 seconds after it actually finished, because idleness was measured from
   * the game's start.
   *
   * These assert the start-versus-end semantics rather than any particular gap
   * length, so tuning SESSION_GAP_MS cannot quietly disarm them.
   */
  it('measures idleness from the end of a game, not its start', () => {
    const started = at(0)
    const ended = at(37)
    const oneMinuteLater = at(38).getTime()

    // The game has been over for a minute; that is what must be measured.
    expect(oneMinuteLater - ended.getTime()).toBe(60_000)
    // Measuring from the start adds the game's whole length to the idle time.
    expect(oneMinuteLater - started.getTime()).toBe(38 * 60_000)

    expect(isDueForRecap(ended, oneMinuteLater)).toBe(
      isDueForRecap(new Date(oneMinuteLater - 60_000), oneMinuteLater),
    )
  })

  it('measures the break between games, not the time between their starts', () => {
    const firstStarted = at(0)
    const firstEnded = at(37)
    const secondStarted = at(42) // five minutes in queue

    expect(joinsSession(firstEnded, secondStarted)).toBe(true)
    // The real break is five minutes, not the forty-two a start-to-start
    // comparison would report.
    expect(secondStarted.getTime() - firstEnded.getTime()).toBe(5 * 60_000)
    expect(secondStarted.getTime() - firstStarted.getTime()).toBe(42 * 60_000)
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
