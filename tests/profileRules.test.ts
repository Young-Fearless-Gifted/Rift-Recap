import { describe, expect, it } from 'vitest'
import { cardDetails, championPool, mainRole } from '../src/features/profileRules.ts'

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

describe('main role', () => {
  it('is the role played most, ignoring remakes with no role', () => {
    expect(mainRole(['UTILITY', 'MIDDLE', 'UTILITY', null, null, null])).toBe('UTILITY')
  })

  it('breaks a tie in map order and has no answer with no games', () => {
    expect(mainRole(['BOTTOM', 'TOP'])).toBe('TOP')
    expect(mainRole([])).toBeNull()
  })
})

describe('card details', () => {
  const played = (champion: string, win: boolean, score: number, badge: string | null = null) => ({
    ...game(champion, win, score), badge, isMvp: badge === 'MVP', startedAt: new Date(Date.UTC(2026, 11, 1)),
  })

  it('shows the best game, and counts badges without the MVP', () => {
    const details = cardDetails([
      played('Sona', true, 6, 'VISION_KING'), played('Ahri', false, 8.4, 'MVP'),
      played('Sona', true, 7, 'VISION_KING'), played('Sona', false, 5, 'FRONTLINE'),
    ])
    expect(details.best).toMatchObject({ champion: 'Ahri', score: 8.4 })
    expect(details.badges).toEqual([{ key: 'VISION_KING', count: 2 }, { key: 'FRONTLINE', count: 1 }])
    expect(details.champions.map((entry) => entry.champion)).toEqual(['Sona', 'Ahri'])
  })

  it('counts only champions they won on toward the champion milestone', () => {
    const { next } = cardDetails([played('Sona', true, 6), played('Ahri', false, 6), played('Lux', true, 6)])
    expect(next).toContainEqual({ key: 'CHAMPION_POOL', label: 'Win on 3 champions', have: 2, need: 3 })
  })

  it('has no best game when nothing was scored', () => {
    expect(cardDetails([played('Sona', true, 0)]).best).toBeNull()
  })
})
