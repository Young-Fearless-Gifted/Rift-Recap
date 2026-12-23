import { describe, expect, it } from 'vitest'
import {
  AWARDS_HOUR,
  AWARD_LABELS,
  awardsDue,
  nextAwardsAt,
  bestEntry,
  improvement,
  ladderPoints,
  lpClimb,
  type AwardKey,
} from '../src/features/awardRules.ts'

/** Days after Sunday 2026-12-06 and an hour, on a clock in Los Angeles (UTC-8 in winter). */
const on = (day: number, hour: number): Date => new Date(Date.UTC(2026, 11, 6 + day, hour + 8))

describe('picking a winner', () => {
  it('takes the highest value', () => {
    expect(bestEntry([{ v: 1 }, { v: 5 }, { v: 3 }], (e) => e.v)).toEqual({ v: 5 })
  })

  it('gives no award when nothing beats zero', () => {
    expect(bestEntry([{ v: 0 }, { v: 0 }], (e) => e.v)).toBeNull()
    expect(bestEntry([], (e: { v: number }) => e.v)).toBeNull()
  })

  it('ignores negatives rather than crowning the least bad', () => {
    expect(bestEntry([{ v: -1 }, { v: -5 }], (e) => e.v)).toBeNull()
  })
})

describe('ladder points', () => {
  it('counts a climb across a tier boundary correctly', () => {
    const climb = lpClimb({
      first: { position: { tier: 'GOLD', division: 'I' }, lp: 90 },
      last: { position: { tier: 'PLATINUM', division: 'IV' }, lp: 10 },
    })
    expect(climb).toBe(20)
  })

  it('counts a climb inside one division', () => {
    expect(
      lpClimb({
        first: { position: { tier: 'GOLD', division: 'II' }, lp: 20 },
        last: { position: { tier: 'GOLD', division: 'II' }, lp: 68 },
      }),
    ).toBe(48)
  })

  it('reports nothing for a flat week', () => {
    expect(
      lpClimb({
        first: { position: { tier: 'GOLD', division: 'II' }, lp: 20 },
        last: { position: { tier: 'GOLD', division: 'II' }, lp: 20 },
      }),
    ).toBeNull()
  })

  it('reports nothing for a week spent falling — there is no drop award', () => {
    expect(
      lpClimb({
        first: { position: { tier: 'PLATINUM', division: 'IV' }, lp: 40 },
        last: { position: { tier: 'GOLD', division: 'I' }, lp: 10 },
      }),
    ).toBeNull()
  })

  it('reports nothing for a tier it does not know', () => {
    expect(ladderPoints({ tier: 'MYTHIC', division: 'I' }, 10)).toBeNull()
  })
})

describe('most improved', () => {
  it('reports a gain on last week', () => {
    expect(improvement({ games: 5, avgScore: 5 }, { games: 5, avgScore: 6.5 })).toBeCloseTo(1.5)
  })

  it('reports nothing when the average fell', () => {
    expect(improvement({ games: 5, avgScore: 7 }, { games: 5, avgScore: 6 })).toBeNull()
  })

  it('needs enough games in both weeks to compare honestly', () => {
    expect(improvement({ games: 1, avgScore: 3 }, { games: 5, avgScore: 8 })).toBeNull()
    expect(improvement({ games: 5, avgScore: 3 }, { games: 1, avgScore: 8 })).toBeNull()
  })
})

describe('the Sunday gate', () => {
  it('fires on Sunday evening', () => {
    expect(awardsDue(on(0, AWARDS_HOUR), null)).toBe(true)
  })

  it('waits until the evening', () => {
    expect(awardsDue(on(0, AWARDS_HOUR - 1), null)).toBe(false)
  })

  it('does not fire on any other day', () => {
    for (const day of [1, 2, 3, 4, 5, 6]) {
      expect(awardsDue(on(day, 20), null), `day offset ${day}`).toBe(false)
    }
  })

  it('does not post twice on the same Sunday after a restart', () => {
    const posted = on(0, AWARDS_HOUR)
    expect(awardsDue(on(0, AWARDS_HOUR + 2), posted)).toBe(false)
  })

  it('fires again the following Sunday', () => {
    expect(awardsDue(on(7, AWARDS_HOUR), on(0, AWARDS_HOUR))).toBe(true)
  })

  it('has a label for every award', () => {
    const keys: AwardKey[] = [
      'MOST_MVPS',
      'BEST_SINGLE_GAME',
      'BIGGEST_LP_CLIMB',
      'MOST_IMPROVED',
      'LONGEST_WIN_STREAK',
      'DUO_OF_THE_WEEK',
    ]
    for (const key of keys) expect(AWARD_LABELS[key]).toBeTruthy()
  })
})

describe('the next weekly awards', () => {
  it('is the coming Sunday evening', () => {
    expect(nextAwardsAt(on(2, 14))).toEqual(on(7, AWARDS_HOUR))
    expect(nextAwardsAt(on(0, 9))).toEqual(on(0, AWARDS_HOUR))
  })

  it('moves on a week the moment this one is due', () => {
    expect(nextAwardsAt(on(0, AWARDS_HOUR))).toEqual(on(7, AWARDS_HOUR))
  })

  it('is evening for the players wherever the bot runs', () => {
    // 18:00 UTC on a Sunday is 10 in the morning in Los Angeles.
    expect(awardsDue(new Date('2026-12-20T18:00:00Z'), null)).toBe(false)
    expect(awardsDue(new Date('2026-12-21T02:00:00Z'), null)).toBe(true)
  })

  it('stays at six when the clocks change that morning', () => {
    // Summer time starts on Sunday 2027-03-14, so the evening is UTC-7.
    expect(nextAwardsAt(new Date('2027-03-13T20:00:00Z'))).toEqual(new Date('2027-03-15T01:00:00Z'))
    // And ends on Sunday 2027-11-07.
    expect(nextAwardsAt(new Date('2027-11-06T20:00:00Z'))).toEqual(new Date('2027-11-08T02:00:00Z'))
  })
})
