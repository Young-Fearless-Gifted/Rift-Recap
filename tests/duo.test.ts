import { describe, expect, it } from 'vitest'
import {
  MIN_DUO_GAMES,
  MIN_LINEUP_GAMES,
  bestFive,
  crownedDuo,
  duoBetween,
  duoRecordsFrom,
  latestSquadGames,
  lineupRecordsFrom,
  listedDuos,
  rankDuos,
  stackSummaryFrom,
  winRate,
  type SquadAppearance,
} from '../src/features/duoRules.ts'

/** One squad game: everyone named played on the same team, and all won or all lost. */
function game(
  matchId: string,
  win: boolean,
  scores: Readonly<Record<string, number>>,
  isFullSquad = false,
  champions: Readonly<Record<string, string>> = {},
): SquadAppearance[] {
  return Object.entries(scores).map(([puuid, score]) => ({
    matchId,
    puuid,
    win,
    score,
    isFullSquad,
    champion: champions[puuid] ?? 'Ahri',
  }))
}

describe('pair champions', () => {
  it('names the two champions they bring together most, and how that went', () => {
    const [record] = duoRecordsFrom([
      ...game('m1', true, { a: 6, b: 7 }, false, { a: 'Sona', b: 'Ekko' }),
      ...game('m2', false, { a: 6, b: 7 }, false, { a: 'Sona', b: 'Ekko' }),
      ...game('m3', true, { a: 6, b: 7 }, false, { a: 'Nami', b: 'Ekko' }),
    ])
    expect(record?.combo).toEqual({ champions: ['Sona', 'Ekko'], games: 2, wins: 1 })
  })

  it('reports what each one plays most in their shared games', () => {
    const records = duoRecordsFrom([
      ...game('m1', true, { a: 6, b: 7 }, false, { a: 'Sona', b: 'Ahri' }),
      ...game('m2', true, { a: 6, b: 7 }, false, { a: 'Sona', b: 'Jinx' }),
      ...game('m3', false, { a: 6, b: 7 }, false, { a: 'Lulu', b: 'Ahri' }),
    ])

    expect(records).toHaveLength(1)
    // a: Sona twice, Lulu once. b: Ahri twice, Jinx once.
    expect(records[0]?.champions).toEqual(['Sona', 'Ahri'])
  })

  it('breaks a tie the same way every time', () => {
    const records = duoRecordsFrom([
      ...game('m1', true, { a: 6, b: 7 }, false, { a: 'Zed', b: 'Ahri' }),
      ...game('m2', true, { a: 6, b: 7 }, false, { a: 'Ahri', b: 'Zed' }),
    ])

    // One game each: the alphabetically first name wins, for both players.
    expect(records[0]?.champions).toEqual(['Ahri', 'Ahri'])
  })
})

describe('duo records', () => {
  it('counts every pair inside a stack, so a 3-stack feeds three duos', () => {
    const records = duoRecordsFrom(game('m1', true, { a: 6, b: 7, c: 8 }))

    expect(records).toHaveLength(3)
    expect(records.map((record) => record.puuids.join('+')).sort()).toEqual(['a+b', 'a+c', 'b+c'])
    for (const record of records) {
      expect(record.games).toBe(1)
      expect(record.wins).toBe(1)
      expect(record.losses).toBe(0)
    }
  })

  it('identifies a pair the same way whichever order they are given in', () => {
    const records = duoRecordsFrom(game('m1', true, { zed: 6, ahri: 7 }))

    expect(records[0]?.puuids).toEqual(['ahri', 'zed'])
    expect(duoBetween(records, 'zed', 'ahri')).toBe(duoBetween(records, 'ahri', 'zed'))
    expect(duoBetween(records, 'zed', 'ahri')?.games).toBe(1)
  })

  it('adds up wins and losses across games together', () => {
    const records = duoRecordsFrom([
      ...game('m1', true, { a: 6, b: 6 }),
      ...game('m2', true, { a: 7, b: 7 }),
      ...game('m3', false, { a: 5, b: 5 }),
    ])

    const pair = duoBetween(records, 'a', 'b')
    expect(pair?.games).toBe(3)
    expect(pair?.wins).toBe(2)
    expect(pair?.losses).toBe(1)
    expect(winRate(pair!)).toBeCloseTo(2 / 3)
  })

  it('averages both players scores across their shared games', () => {
    const records = duoRecordsFrom([
      ...game('m1', true, { a: 8, b: 6 }), // pair average 7
      ...game('m2', true, { a: 4, b: 6 }), // pair average 5
    ])

    expect(duoBetween(records, 'a', 'b')?.avgScore).toBeCloseTo(6)
  })

  it('remembers the best shared game', () => {
    const records = duoRecordsFrom([
      ...game('m1', true, { a: 5, b: 5 }),
      ...game('m2', true, { a: 9, b: 8 }),
      ...game('m3', false, { a: 6, b: 6 }),
    ])

    const pair = duoBetween(records, 'a', 'b')
    expect(pair?.bestMatchId).toBe('m2')
    expect(pair?.bestAvgScore).toBeCloseTo(8.5)
  })

  it('never pairs players who were not in the same game', () => {
    const records = duoRecordsFrom([
      ...game('m1', true, { a: 6, b: 6 }),
      ...game('m2', true, { c: 6, d: 6 }),
    ])

    expect(records).toHaveLength(2)
    expect(duoBetween(records, 'a', 'c')).toBeNull()
  })

  it('returns nothing for a server with no squad games', () => {
    expect(duoRecordsFrom([])).toEqual([])
  })
})

describe('ranking and crowning duos', () => {
  const records = duoRecordsFrom([
    // a+b: 3 games, 3 wins
    ...game('m1', true, { a: 7, b: 7 }),
    ...game('m2', true, { a: 7, b: 7 }),
    ...game('m3', true, { a: 7, b: 7 }),
    // c+d: 4 games, 2 wins
    ...game('m4', true, { c: 6, d: 6 }),
    ...game('m5', true, { c: 6, d: 6 }),
    ...game('m6', false, { c: 6, d: 6 }),
    ...game('m7', false, { c: 6, d: 6 }),
    // e+f: 1 game, 1 win — too few games to be crowned
    ...game('m8', true, { e: 9, f: 9 }),
  ])

  it('orders by record together, then by games played', () => {
    const ranked = rankDuos(records)
    expect(ranked[0]?.puuids.join('+')).toBe('a+b')
  })

  it('only crowns a pair with enough games together', () => {
    expect(MIN_DUO_GAMES).toBe(3)
    expect(crownedDuo(records)?.puuids.join('+')).toBe('a+b')

    const thin = duoRecordsFrom(game('m1', true, { e: 9, f: 9 }))
    expect(crownedDuo(thin)).toBeNull()
  })

  it('requires an even record or better to crown a duo', () => {
    const losses = duoRecordsFrom([
      ...game('m1', true, { a: 6, b: 6 }),
      ...game('m2', false, { a: 6, b: 6 }),
      ...game('m3', false, { a: 6, b: 6 }),
    ])
    const even = records.filter((pair) => pair.puuids.join('+') === 'c+d')

    expect(crownedDuo(losses)).toBeNull()
    expect(duoBetween(losses, 'a', 'b')?.losses).toBe(2)
    expect(crownedDuo([...losses, ...even])?.puuids.join('+')).toBe('c+d')
  })

  it('leaves losing pairs off the public list, so there is no worst duo', () => {
    const withLosing = duoRecordsFrom([
      ...game('m1', true, { a: 7, b: 7 }),
      ...game('m2', false, { x: 6, y: 6 }),
      ...game('m3', false, { x: 6, y: 6 }),
    ])

    const listed = listedDuos(withLosing).map((pair) => pair.puuids.join('+'))
    expect(listed).toContain('a+b')
    expect(listed).not.toContain('x+y')

    // Still available when that pair looks themselves up.
    expect(duoBetween(withLosing, 'x', 'y')?.losses).toBe(2)
  })

  it('keeps an even pair on the list', () => {
    const even = duoRecordsFrom([
      ...game('m1', true, { a: 6, b: 6 }),
      ...game('m2', false, { a: 6, b: 6 }),
    ])

    expect(listedDuos(even)).toHaveLength(1)
  })
})

describe('full squad lineups', () => {
  const five = { a: 7, b: 6, c: 8, d: 5, e: 9 }

  it('ignores games that were not full squads', () => {
    const appearances = [
      ...game('m1', true, { a: 7, b: 6 }), // 2-stack
      ...game('m2', true, five, true),
    ]

    const lineups = lineupRecordsFrom(appearances)
    expect(lineups).toHaveLength(1)
    expect(lineups[0]?.puuids).toEqual(['a', 'b', 'c', 'd', 'e'])
  })

  it('groups games by exactly who was in the lineup', () => {
    const lineups = lineupRecordsFrom([
      ...game('m1', true, five, true),
      ...game('m2', false, five, true),
      ...game('m3', true, { a: 7, b: 6, c: 8, d: 5, f: 9 }, true), // f instead of e
    ])

    expect(lineups).toHaveLength(2)
    const original = lineups.find((lineup) => lineup.puuids.includes('e'))
    expect(original?.games).toBe(2)
    expect(original?.wins).toBe(1)
    expect(original?.losses).toBe(1)
  })

  it('averages the whole lineup, not one player', () => {
    const lineups = lineupRecordsFrom(game('m1', true, five, true))
    expect(lineups[0]?.avgScore).toBeCloseTo((7 + 6 + 8 + 5 + 9) / 5)
  })

  it('only crowns a Best Five with enough games together', () => {
    expect(MIN_LINEUP_GAMES).toBe(3)
    expect(bestFive(lineupRecordsFrom(game('m1', true, five, true)))).toBeNull()

    const seasoned = lineupRecordsFrom([
      ...game('m1', true, five, true),
      ...game('m2', true, five, true),
      ...game('m3', false, five, true),
    ])
    expect(bestFive(seasoned)?.games).toBe(3)
  })
})

describe('stack summary', () => {
  const five = { a: 7, b: 6, c: 8, d: 5, e: 9 }

  it('reports zeros and no Best Five before any full squad game', () => {
    const summary = stackSummaryFrom(game('m1', true, { a: 7, b: 6 }))

    expect(summary.games).toBe(0)
    expect(summary.wins).toBe(0)
    expect(summary.losses).toBe(0)
    expect(summary.avgScore).toBe(0)
    expect(summary.lineup).toBeNull()
    expect(summary.crowned).toBe(false)
  })

  it('counts only full squad games in the record', () => {
    const summary = stackSummaryFrom([
      ...game('m1', true, { a: 7, b: 6 }),
      ...game('m2', true, five, true),
      ...game('m3', false, five, true),
    ])

    expect(summary.games).toBe(2)
    expect(summary.wins).toBe(1)
    expect(summary.losses).toBe(1)
    expect(summary.avgScore).toBeCloseTo(7)
  })
})

describe('the latest squad games', () => {
  const at = (matchId: string, day: number, roles: Readonly<Record<string, string>>) =>
    game(matchId, day % 2 === 0, Object.fromEntries(Object.keys(roles).map((name) => [name, 6]))).map((row) => ({
      ...row, role: roles[row.puuid], startedAt: new Date(Date.UTC(2026, 11, day)),
    }))

  it('lists the newest first, players from Top to Support, up to the limit', () => {
    const log = latestSquadGames(
      [
        ...at('old', 1, { a: 'TOP', b: 'MIDDLE' }),
        ...at('new', 4, { a: 'UTILITY', b: 'JUNGLE' }),
        ...at('mid', 3, { a: 'TOP', b: 'BOTTOM' }),
      ],
      2,
    )
    expect(log.map((entry) => entry.matchId)).toEqual(['new', 'mid'])
    expect(log[0]?.win).toBe(true)
    expect(log[0]?.players.map((player) => player.puuid)).toEqual(['b', 'a'])
  })
})
