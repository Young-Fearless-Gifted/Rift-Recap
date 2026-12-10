import { describe, expect, it } from 'vitest'
import {
  bestFive,
  bestRun,
  lineupChampions,
  stackMvps,
  stackSummaryFrom,
  stackTotals,
  type SquadAppearance,
} from '../src/features/duoRules.ts'

const FIVE = ['a', 'b', 'c', 'd', 'e']

/** One full-squad game, every member present. */
function game(
  matchId: string,
  win: boolean,
  extras: Partial<SquadAppearance> & { readonly day?: number; readonly mvp?: string } = {},
): SquadAppearance[] {
  const { day = 1, mvp, ...rest } = extras
  return FIVE.map((puuid) => ({
    matchId,
    puuid,
    win,
    score: 6,
    isFullSquad: true,
    champion: 'Ahri',
    kills: 5,
    deaths: 4,
    assists: 8,
    objectiveTakedowns: 2,
    visionScore: 20,
    isMvp: mvp === puuid,
    startedAt: new Date(Date.UTC(2026, 11, day)),
    durationS: 1_800,
    ...rest,
  }))
}

describe('the Best Five crown', () => {
  // listedDuos keeps pairs at or above an even record, because "the bottom of
  // a sorted list reads as a callout". The crown skipped that check and put
  // 3W 4L on a card as "Best Five" — five people named, worst number called
  // their best.
  it('is not given to a losing lineup', () => {
    const losing = [
      ...game('m1', true, { day: 1 }),
      ...game('m2', false, { day: 2 }),
      ...game('m3', false, { day: 3 }),
    ]

    // Directly: a lineup with enough games but a losing record wins no crown.
    expect(
      bestFive([{ puuids: FIVE, games: 3, wins: 1, losses: 2, avgScore: 6 }]),
    ).toBeNull()

    const summary = stackSummaryFrom(losing)
    expect(summary.crowned).toBe(false)
    // The lineup is still shown — it just is not called the best.
    expect(summary.lineup?.games).toBe(3)
    expect(summary.lineup?.wins).toBe(1)
  })

  it('is given once the lineup is at or above even', () => {
    const even = [
      ...game('m1', true, { day: 1 }),
      ...game('m2', true, { day: 2 }),
      ...game('m3', false, { day: 3 }),
    ]

    const summary = stackSummaryFrom(even)
    expect(summary.crowned).toBe(true)
    expect(summary.lineup?.wins).toBe(2)
  })

  it('still needs the game minimum', () => {
    const summary = stackSummaryFrom([...game('m1', true), ...game('m2', true)])

    expect(summary.crowned).toBe(false)
    expect(summary.lineup?.games).toBe(2)
  })
})

describe('what the stack has done together', () => {
  it('adds up every member but counts game length once', () => {
    const totals = stackTotals([...game('m1', true, { day: 1 }), ...game('m2', false, { day: 2 })])

    // Five players, two games.
    expect(totals.kills).toBe(50)
    expect(totals.assists).toBe(80)
    expect(totals.objectives).toBe(20)
    expect(totals.vision).toBe(200)
    // Two 30-minute games is one hour, not five hours — duration belongs to
    // the match, not to each player in it.
    expect(totals.hours).toBe(1)
  })

  it('counts the longest run of wins in the order played', () => {
    const run = bestRun([
      ...game('m3', true, { day: 3 }),
      ...game('m1', true, { day: 1 }),
      ...game('m4', false, { day: 4 }),
      ...game('m2', true, { day: 2 }),
    ])

    // Oldest first that is W W W L, so three.
    expect(run).toBe(3)
  })

  it('names the best game by everyone averaged, not one player', () => {
    const summary = stackSummaryFrom([
      ...game('m1', true, { day: 1, score: 5 }),
      ...game('m2', false, { day: 2, score: 8 }),
    ])

    expect(summary.bestNight?.avgScore).toBe(8)
    expect(summary.bestNight?.win).toBe(false)
  })

  it('spreads MVPs without placing anyone last', () => {
    const mvps = stackMvps([
      ...game('m1', true, { day: 1, mvp: 'a' }),
      ...game('m2', true, { day: 2, mvp: 'a' }),
      ...game('m3', true, { day: 3, mvp: 'b' }),
    ])

    expect(mvps).toEqual([
      { puuid: 'a', mvps: 2 },
      { puuid: 'b', mvps: 1 },
    ])
    // Members with none are absent rather than ranked at the bottom.
    expect(mvps.some((row) => row.puuid === 'c')).toBe(false)
  })

  it('gives each member the champion they play most as this five', () => {
    const appearances = [
      ...game('m1', true, { day: 1 }).map((a) =>
        a.puuid === 'a' ? { ...a, champion: 'Graves' } : a,
      ),
      ...game('m2', true, { day: 2 }).map((a) =>
        a.puuid === 'a' ? { ...a, champion: 'Graves' } : a,
      ),
      ...game('m3', true, { day: 3 }).map((a) =>
        a.puuid === 'a' ? { ...a, champion: 'Ekko' } : a,
      ),
    ]

    expect(lineupChampions(appearances, ['a', 'b'])).toEqual(['Graves', 'Ahri'])
  })
})
