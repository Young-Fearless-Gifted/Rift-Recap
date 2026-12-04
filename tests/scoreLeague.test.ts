import { describe, expect, it } from 'vitest'
import {
  ROLE_WEIGHTS,
  SCORED_STATS,
  parseRole,
  percentileOf,
  scoreFromPercentiles,
  scoreLobby,
  type Percentiles,
} from '../src/matches/scoreLeague.ts'
import { match, participant } from './factories.ts'

const flat = (value: number): Percentiles =>
  Object.fromEntries(SCORED_STATS.map((stat) => [stat, value])) as Percentiles

const only = (stat: keyof Percentiles): Percentiles => ({ ...flat(0), [stat]: 1 })

describe('percentileOf', () => {
  it('puts the best at 1 and the worst at 0', () => {
    const all = [1, 2, 3, 4, 5]
    expect(percentileOf(5, all)).toBe(1)
    expect(percentileOf(1, all)).toBe(0)
    expect(percentileOf(3, all)).toBe(0.5)
  })

  it('splits ties evenly', () => {
    // Two players tied at the bottom, one clear best.
    expect(percentileOf(1, [1, 1, 2])).toBe(0.25)
    expect(percentileOf(2, [1, 1, 2])).toBe(1)
  })

  it('does not count the player as their own competition', () => {
    expect(percentileOf(7, [7, 7])).toBe(0.5)
  })

  it('handles a one-player lobby', () => {
    expect(percentileOf(5, [5])).toBe(0.5)
  })
})

describe('scoreFromPercentiles', () => {
  it('maps a perfect lobby-best line to 10 and a worst line to 0', () => {
    expect(scoreFromPercentiles(flat(1), 'MIDDLE')).toBe(10)
    expect(scoreFromPercentiles(flat(0), 'MIDDLE')).toBe(0)
  })

  it('ignores CS for supports, whose CS weight is zero', () => {
    expect(ROLE_WEIGHTS.csPerMinute.UTILITY).toBe(0)
    expect(scoreFromPercentiles(only('csPerMinute'), 'UTILITY')).toBe(0)
  })

  it('rewards CS for bot lane, whose CS weight is highest', () => {
    const score = scoreFromPercentiles(only('csPerMinute'), 'BOTTOM')
    // weight 2 out of a role total of 8.5
    expect(score).toBeCloseTo((10 * 2) / 8.5, 6)
  })

  it('weights every stat equally when the role is unknown', () => {
    expect(scoreFromPercentiles(only('csPerMinute'), null)).toBeCloseTo(10 / 6, 6)
    expect(parseRole('')).toBeNull()
    expect(parseRole('UTILITY')).toBe('UTILITY')
  })

  it('stays inside 0-10 for any input', () => {
    expect(scoreFromPercentiles(flat(1.5), 'TOP')).toBe(10)
    expect(scoreFromPercentiles(flat(-1), 'TOP')).toBe(0)
  })
})

describe('scoreLobby', () => {
  it('scores against all ten players, not just one team', () => {
    // One carry on each team, eight filler players.
    const filler = Array.from({ length: 8 }, (_, index) =>
      participant({
        puuid: `filler-${index}`,
        teamId: index < 4 ? 100 : 200,
        kills: 1,
        deaths: 5,
        assists: 1,
        totalDamageDealtToChampions: 5_000,
        goldEarned: 8_000,
        visionScore: 10,
        totalMinionsKilled: 100,
      }),
    )
    const carry = participant({
      puuid: 'carry',
      teamId: 100,
      kills: 15,
      deaths: 1,
      assists: 10,
      totalDamageDealtToChampions: 40_000,
      goldEarned: 20_000,
      visionScore: 40,
      totalMinionsKilled: 300,
    })
    const enemyCarry = participant({
      puuid: 'enemy',
      teamId: 200,
      kills: 10,
      deaths: 3,
      assists: 5,
      totalDamageDealtToChampions: 30_000,
      goldEarned: 16_000,
      visionScore: 30,
      totalMinionsKilled: 250,
    })

    const scored = scoreLobby(match([carry, enemyCarry, ...filler]))

    expect(scored.size).toBe(10)
    const best = scored.get('carry')
    const second = scored.get('enemy')
    expect(best).toBeDefined()
    expect(second).toBeDefined()
    expect(best!.score).toBeGreaterThan(second!.score)
    // The losing team's carry still outscores the winning team's filler.
    expect(second!.score).toBeGreaterThan(scored.get('filler-0')!.score)
  })

  it('computes damage share and kill participation within a team', () => {
    const a = participant({ puuid: 'a', teamId: 100, kills: 6, assists: 2, totalDamageDealtToChampions: 30_000 })
    const b = participant({ puuid: 'b', teamId: 100, kills: 2, assists: 6, totalDamageDealtToChampions: 10_000 })
    const scored = scoreLobby(match([a, b]))

    expect(scored.get('a')!.stats.damageShare).toBeCloseTo(0.75, 6)
    expect(scored.get('b')!.stats.damageShare).toBeCloseTo(0.25, 6)
    // Team has 8 kills; a took part in 6 + 2.
    expect(scored.get('a')!.stats.killParticipation).toBeCloseTo(1, 6)
  })

  it('survives a team with no kills', () => {
    const a = participant({ puuid: 'a', teamId: 100, kills: 0, assists: 0 })
    const b = participant({ puuid: 'b', teamId: 100, kills: 0, assists: 0 })
    const scored = scoreLobby(match([a, b]))
    expect(scored.get('a')!.stats.killParticipation).toBe(0)
    expect(Number.isFinite(scored.get('a')!.score)).toBe(true)
  })
})

/**
 * These weights were checked against ten real tracked performances on
 * 2026-12-03 and the resulting scores matched how those games actually felt.
 *
 * This test exists to make changing them deliberate. If you are here because it
 * failed: that is the point — update the numbers below and re-validate with
 * `npm run rescore`, which recomputes every stored game for free.
 */
describe('validated role weights', () => {
  it('still holds the weights that were signed off against real games', () => {
    expect(ROLE_WEIGHTS).toEqual({
      killParticipation: { TOP: 1, JUNGLE: 2, MIDDLE: 1.5, BOTTOM: 1.5, UTILITY: 2 },
      kda: { TOP: 1.5, JUNGLE: 1.5, MIDDLE: 1.5, BOTTOM: 1.5, UTILITY: 1.5 },
      damageShare: { TOP: 1.5, JUNGLE: 1, MIDDLE: 2, BOTTOM: 2, UTILITY: 0.5 },
      csPerMinute: { TOP: 1.5, JUNGLE: 0.5, MIDDLE: 1.5, BOTTOM: 2, UTILITY: 0 },
      goldPerMinute: { TOP: 1, JUNGLE: 1, MIDDLE: 1, BOTTOM: 1, UTILITY: 0.5 },
      visionPerMinute: { TOP: 0.5, JUNGLE: 1, MIDDLE: 0.5, BOTTOM: 0.5, UTILITY: 2 },
    })
  })

  it('never lets one stat decide a role on its own', () => {
    for (const role of ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'] as const) {
      const total = SCORED_STATS.reduce((sum, stat) => sum + ROLE_WEIGHTS[stat][role], 0)
      for (const stat of SCORED_STATS) {
        expect(ROLE_WEIGHTS[stat][role] / total, `${stat} for ${role}`).toBeLessThan(0.5)
      }
    }
  })
})
