import { describe, expect, it } from 'vitest'
import {
  BADGES,
  assignBadges,
  badgeLine,
  badgeStatsOf,
  findMvp,
  type BadgeStat,
  type SquadMember,
} from '../src/matches/badges.ts'
import { participant } from './factories.ts'

const stats = (overrides: Partial<Record<BadgeStat, number>> = {}): Record<BadgeStat, number> => ({
  damageShare: 0.1,
  visionScore: 10,
  tankiness: 1_000,
  objectives: 0,
  killParticipation: 0.1,
  csPerMinute: 1,
  ...overrides,
})

const member = (puuid: string, score: number, s: Partial<Record<BadgeStat, number>> = {}): SquadMember => ({
  puuid,
  score,
  badgeStats: stats(s),
})

describe('findMvp', () => {
  it('is the highest score in the squad', () => {
    expect(findMvp([member('a', 5), member('b', 8), member('c', 2)])).toBe('b')
  })

  it('is nobody when only one player is linked', () => {
    expect(findMvp([member('a', 9)])).toBeNull()
  })
})

describe('assignBadges', () => {
  it('gives no badges to a squad of one', () => {
    expect(assignBadges([member('solo', 9)]).size).toBe(0)
  })

  it('never badges the MVP', () => {
    const squad = [member('mvp', 9), member('other', 4, { visionScore: 99 })]
    const badges = assignBadges(squad)
    expect(badges.has('mvp')).toBe(false)
    expect(badges.get('other')).toBe('VISION_KING')
  })

  it('gives each player the stat they stand highest in', () => {
    const squad = [
      member('mvp', 9.5),
      member('tank', 6, { tankiness: 50_000 }),
      member('farmer', 5, { csPerMinute: 9 }),
      member('warden', 4, { visionScore: 80 }),
    ]
    const badges = assignBadges(squad)

    expect(badges.get('tank')).toBe('FRONTLINE')
    expect(badges.get('farmer')).toBe('FARM_LORD')
    expect(badges.get('warden')).toBe('VISION_KING')
  })

  it('hands out each badge at most once', () => {
    const squad = [
      member('mvp', 9),
      member('a', 5, { visionScore: 80 }),
      member('b', 4, { visionScore: 79 }),
      member('c', 3, { visionScore: 78 }),
    ]
    const badges = assignBadges(squad)
    const handed = [...badges.values()]

    expect(new Set(handed).size).toBe(handed.length)
    expect(badges.get('a')).toBe('VISION_KING')
  })

  it('breaks a two-way lead by the bigger margin', () => {
    // `dual` leads both vision and objectives, but the objectives lead is larger.
    const squad = [
      member('mvp', 9),
      member('dual', 6, { visionScore: 50, objectives: 10 }),
      member('rival', 5, { visionScore: 49, objectives: 1 }),
    ]
    const badges = assignBadges(squad)

    expect(badges.get('dual')).toBe('OBJECTIVE_HUNTER')
    expect(badges.get('rival')).toBe('VISION_KING')
  })

  it('names nobody after something they did the least of', () => {
    const squad = [
      member('mvp', 9, { damageShare: 0.5, visionScore: 40, tankiness: 9_000, killParticipation: 0.8, csPerMinute: 8 }),
      member('quiet', 3, { damageShare: 0.1, visionScore: 5, tankiness: 500, killParticipation: 0.2, csPerMinute: 2 }),
    ]
    expect(assignBadges(squad).size).toBe(0)
  })

  it('gives none for vision, farm or objectives where there are none, or for kills in Arena', () => {
    const played = participant({ visionScore: 30, turretTakedowns: 4, totalDamageTaken: 20_000 })
    expect(badgeStatsOf(played, 0.6, 7, 0.3, false)).toEqual({
      damageShare: 0.3, killParticipation: 0.6, tankiness: 20_000, visionScore: 0, objectives: 0, csPerMinute: 0,
    })
    expect(badgeStatsOf({ ...played, playerSubteamId: 3 }, 1, 7, 0.6, false).killParticipation).toBe(0)
  })

  it('says what each one was for', () => {
    const row = {
      damageShare: 0.314, visionScore: 52, damageTaken: 34_400, objectiveTakedowns: 1, killParticipation: 0.7, csPerMinute: 8.04,
    }
    expect((Object.keys(BADGES) as (keyof typeof BADGES)[]).map((badge) => badgeLine(badge, row))).toEqual([
      '31% of the damage', '52 vision score', '34k damage soaked', '1 objective', '70% of the kills', '8.0 CS a minute',
    ])
  })

  it('only ever awards positive badges', () => {
    const labels = Object.values(BADGES).map((badge) => badge.label)
    expect(labels).toEqual([
      'Big Damage',
      'Vision King',
      'Frontline',
      'Map Control',
      'In the Fight',
      'Clean Farm',
    ])
  })
})
