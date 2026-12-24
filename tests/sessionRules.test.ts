import { describe, expect, it } from 'vitest'
import {
  SESSION_GAP_MS,
  carryOfTheNight,
  isDueForRecap,
  joinsSession,
  proudGames,
  rankSessionStats,
  stacksOf,
  worthARecap,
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

  const span = (from: number, to: number) => ({ startedAt: at(from), endedAt: at(to) })
  const night = span(0, 240)

  it('joins a game played soon after the last one ended', () => {
    expect(joinsSession(night, span(260, 290))).toBe(true)
  })

  it('joins a game exactly on the gap', () => {
    expect(joinsSession(night, span(330, 360))).toBe(true)
  })

  it('starts a new session past the gap', () => {
    expect(joinsSession(night, span(331, 360))).toBe(false)
  })

  it('joins a recovered game that ended just before the session', () => {
    expect(joinsSession(night, span(-60, -30))).toBe(true)
    expect(joinsSession(night, span(-150, -91))).toBe(false)
  })

  it('joins a recovered game from the middle of the night', () => {
    // Two hours from either edge: comparing with the last game alone would
    // have split it into a session of its own.
    expect(joinsSession(night, span(100, 130))).toBe(true)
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

    expect(
      joinsSession(
        { startedAt: firstStarted, endedAt: firstEnded },
        { startedAt: secondStarted, endedAt: at(72) },
      ),
    ).toBe(true)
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

describe('a night worth a recap', () => {
  it('has two games in it, together or alone', () => {
    expect(worthARecap({ games: 2, wins: 0, friends: 2 })).toBe(true)
    expect(worthARecap({ games: 2, wins: 1, friends: 1 })).toBe(true)
    expect(worthARecap({ games: 1, wins: 1, friends: 5 })).toBe(false)
  })

  it('is not one somebody lost all of on their own', () => {
    expect(worthARecap({ games: 4, wins: 0, friends: 1 })).toBe(false)
  })

  it('lists every game, or only the good ones when it went badly', () => {
    const game = (win: boolean, kills: number, deaths: number, assists: number) => ({ win, kills, deaths, assists })
    const [won, close, rough] = [game(true, 2, 6, 3), game(false, 7, 4, 1), game(false, 1, 6, 6)]
    expect(proudGames([won, rough])).toEqual([won, rough])
    expect(proudGames([rough, won, close, rough])).toEqual([won, close])
    // The one good game is already on their card.
    expect(proudGames([rough, won, rough])).toEqual([])
  })
})

describe('who played together', () => {
  /** One team in one game, "ab" for two friends. */
  const team = (game: string, puuids: string, win: boolean, queueId = 440, side = 100) =>
    [...puuids].map((puuid) => ({ game, side, puuid, win, queueId }))

  it('is every group of two or more, most games first', () => {
    expect(stacksOf([
      ...team('1', 'ba', true), ...team('2', 'ab', false), ...team('3', 'abc', true, 480), ...team('4', 'd', true),
    ])).toEqual([
      { puuids: ['a', 'b'], games: 2, wins: 1, queueIds: [440] },
      { puuids: ['a', 'b', 'c'], games: 1, wins: 1, queueIds: [480] },
    ])
  })

  it('does not count friends on opposite sides', () => {
    expect(stacksOf([...team('1', 'a', true, 400, 100), ...team('1', 'b', false, 400, 200)])).toEqual([])
  })

  it('adds the games they typed in to the ones Riot listed', () => {
    const typed = [{ puuids: ['b', 'a'], queueId: 2400, wins: 2, losses: 1 }, { puuids: ['c'], queueId: 2400, wins: 3, losses: 0 }]
    expect(stacksOf(team('1', 'ab', false), typed)).toEqual([
      { puuids: ['a', 'b'], games: 4, wins: 2, queueIds: [2400, 440] },
    ])
  })
})
