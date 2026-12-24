import { describe, expect, it } from 'vitest'
import {
  AWARDS_HOUR,
  AWARD_LABELS,
  PERSONAL_AWARDS,
  awardsDue,
  goalAfter,
  nextAwardsAt,
  oneEach,
  improvement,
  ladderPoints,
  lpClimb,
  weekStart,
  wrapDue,
  yearStart,
} from '../src/features/awardRules.ts'

/** Days after Sunday 2026-12-06 and an hour, on a clock in Los Angeles (UTC-8 in winter). */
const on = (day: number, hour: number): Date => new Date(Date.UTC(2026, 11, 6 + day, hour + 8))

describe('one award each', () => {
  const claims = (amounts: Record<string, number>) =>
    Object.entries(amounts).map(([puuid, amount]) => ({ puuid, amount, value: String(amount) }))
  const won = (all: Parameters<typeof oneEach>[0]) => oneEach(all).map(({ key, puuid }) => `${key} ${puuid}`)

  it('gives everyone the best thing they led the week in', () => {
    expect(won({
      BEST_SINGLE_GAME: claims({ a: 8.2, b: 7.1, c: 6.4 }),
      MOST_KILLS: claims({ a: 19, b: 12, c: 8 }),
      MOST_ASSISTS: claims({ a: 3, b: 5, c: 24 }),
    })).toEqual(['BEST_SINGLE_GAME a', 'MOST_ASSISTS c'])
  })

  it('leaves an award out rather than hand it to a runner-up', () => {
    // `a` led both, so nobody else can truthfully be given the second one.
    expect(won({ BEST_SINGLE_GAME: claims({ a: 8, b: 7 }), MOST_KILLS: claims({ a: 19, b: 12 }) }))
      .toEqual(['BEST_SINGLE_GAME a'])
  })

  it('settles a tie for whoever has nothing yet', () => {
    expect(won({ BEST_SINGLE_GAME: claims({ a: 8, b: 7 }), MOST_KILLS: claims({ a: 12, b: 12 }) }))
      .toEqual(['BEST_SINGLE_GAME a', 'MOST_KILLS b'])
  })

  it('gives nothing for a zero, or for being the least bad', () => {
    expect(won({ MOST_MVPS: claims({ a: 0, b: 0 }), BIGGEST_LP_CLIMB: claims({ a: -5, b: -40 }), MOST_KILLS: [] })).toEqual([])
  })
})

describe('the weekly goal', () => {
  it('is the next five up from last week, and stays in reach', () => {
    expect([0, 4, 5, 8, 12].map(goalAfter)).toEqual([5, 5, 10, 10, 15])
    expect(goalAfter(200)).toBe(30)
  })

  it('runs from one Sunday’s awards to the next', () => {
    expect(weekStart(on(3, 12))).toEqual(on(0, AWARDS_HOUR))
    expect(weekStart(on(0, AWARDS_HOUR - 1))).toEqual(on(-7, AWARDS_HOUR))
  })
})

describe('the year in review', () => {
  const eve = (hour: number) => new Date(Date.UTC(2026, 11, 31, hour + 8))

  it('goes out once, on New Year’s Eve at the awards’ hour', () => {
    expect(wrapDue(eve(AWARDS_HOUR - 1), null)).toBe(false)
    expect(wrapDue(eve(AWARDS_HOUR), null)).toBe(true)
    expect(wrapDue(eve(AWARDS_HOUR), 2025)).toBe(true)
    expect(wrapDue(eve(23), 2026)).toBe(false)
    expect(wrapDue(on(1, 20), null)).toBe(false)
  })

  it('starts at midnight for the players, not for the server', () => {
    expect(yearStart(2027)).toEqual(new Date('2027-01-01T08:00:00Z'))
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

  it('has a label for every award, and none of them for a worst', () => {
    for (const key of [...PERSONAL_AWARDS, 'CROWD_FAVORITE', 'DUO_OF_THE_WEEK'] as const) {
      expect(AWARD_LABELS[key]).toBeTruthy()
      expect(AWARD_LABELS[key]).not.toMatch(/worst|loss|least|death/i)
    }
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
