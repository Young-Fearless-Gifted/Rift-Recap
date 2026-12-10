import { describe, expect, it } from 'vitest'
import { championPool, mainRole, peakAbove, strongestAreas } from '../src/features/profileRules.ts'

const game = (champion: string, win: boolean, score = 6) => ({
  champion, win, kills: 4, deaths: 2, assists: 6, score,
})

describe('champion pool', () => {
  it('lists the most-played champions first, with their own record', () => {
    const pool = championPool([
      game('Sona', true, 7), game('Sona', false, 6), game('Sona', true, 8),
      game('Ahri', true, 5), game('Lux', false, 9),
    ])
    expect(pool.map((entry) => entry.champion)).toEqual(['Sona', 'Lux', 'Ahri'])
    expect(pool[0]).toMatchObject({ games: 3, wins: 2, losses: 1, kills: 12, deaths: 6, assists: 18 })
    expect(pool[0]?.avgScore).toBeCloseTo(7)
  })

  it('stops at the limit', () => {
    const games = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((name) => game(name, true))
    expect(championPool(games)).toHaveLength(5)
  })
})

describe('strongest areas', () => {
  it('names only the top two, on the 0–10 scale', () => {
    const areas = strongestAreas([
      { combat: 0.5, economy: 0.4, vision: 0.9, objectives: 0.3, utility: 0.7 },
      { combat: 0.5, economy: 0.4, vision: 0.7, objectives: 0.3, utility: 0.7 },
    ])
    expect(areas.map((area) => area.area)).toEqual(['vision', 'utility'])
    expect(areas[0]?.value).toBeCloseTo(8)
  })

  it('ignores a category missing from most games', () => {
    const areas = strongestAreas([
      { combat: 0.5, vision: 0.6, objectives: 0.4 },
      { combat: 0.5, vision: 0.6, objectives: 0.4 },
      { combat: 0.5, economy: 0.99, vision: 0.6, objectives: 0.4 },
    ])
    expect(areas.map((area) => area.area)).not.toContain('economy')
  })
})

describe('peak rank', () => {
  const now = { tier: 'GOLD', division: 'II', lp: 30 }

  it('returns a higher rank from the history', () => {
    const peak = peakAbove([now, { tier: 'PLATINUM', division: 'IV', lp: 10 }], now)
    expect(peak).toMatchObject({ tier: 'PLATINUM', division: 'IV' })
  })

  it('says nothing when today is the peak', () => {
    expect(peakAbove([now, { tier: 'GOLD', division: 'III', lp: 90 }], now)).toBeNull()
  })

  it('does not call more LP in the same division a peak', () => {
    expect(peakAbove([now, { tier: 'GOLD', division: 'II', lp: 95 }], now)).toBeNull()
  })
})

describe('main role', () => {
  it('is the role played most, ignoring remakes with no role', () => {
    expect(mainRole(['UTILITY', 'MIDDLE', 'UTILITY', null, null, null])).toBe('UTILITY')
  })

  it('breaks a tie in map order and has no answer with no games', () => {
    expect(mainRole(['BOTTOM', 'TOP'])).toBe('TOP')
    expect(mainRole([])).toBeNull()
  })
})
