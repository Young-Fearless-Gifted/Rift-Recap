import { describe, expect, it } from 'vitest'
import {
  DIVISIONS,
  GAME_MILESTONE,
  MVP_MILESTONE,
  SIGNATURE_MIN_GAMES,
  TIERS,
  beatsRecord,
  currentWinStreak,
  formatRecordValue,
  isPromotion,
  longestWinStreak,
  milestoneLabel,
  milestonesReached,
  multiKillOf,
  rankLabel,
  rankValue,
  signatureChamp,
} from '../src/features/alertRules.ts'

describe('rank comparison', () => {
  it('orders divisions within a tier from IV up to I', () => {
    expect(rankValue({ tier: 'GOLD', division: 'IV' })).toBeLessThan(
      rankValue({ tier: 'GOLD', division: 'I' })!,
    )
  })

  it('orders tiers, with Emerald between Platinum and Diamond', () => {
    const platinum = rankValue({ tier: 'PLATINUM', division: 'I' })!
    const emerald = rankValue({ tier: 'EMERALD', division: 'IV' })!
    const diamond = rankValue({ tier: 'DIAMOND', division: 'IV' })!

    expect(platinum).toBeLessThan(emerald)
    expect(emerald).toBeLessThan(diamond)
  })

  it('treats a tier it does not know as unranked rather than guessing', () => {
    expect(rankValue({ tier: 'MYTHIC', division: 'I' })).toBeNull()
    expect(isPromotion({ tier: 'GOLD', division: 'I' }, { tier: 'MYTHIC', division: 'I' })).toBe(
      false,
    )
  })

  it('handles apex tiers, which only ever use division I', () => {
    expect(
      isPromotion({ tier: 'DIAMOND', division: 'I' }, { tier: 'MASTER', division: 'I' }),
    ).toBe(true)
  })

  it('reports a climb', () => {
    expect(isPromotion({ tier: 'GOLD', division: 'IV' }, { tier: 'GOLD', division: 'III' })).toBe(
      true,
    )
    expect(isPromotion({ tier: 'GOLD', division: 'I' }, { tier: 'PLATINUM', division: 'IV' })).toBe(
      true,
    )
  })

  it('never reports a demotion as something to post', () => {
    expect(isPromotion({ tier: 'PLATINUM', division: 'IV' }, { tier: 'GOLD', division: 'I' })).toBe(
      false,
    )
    expect(isPromotion({ tier: 'GOLD', division: 'III' }, { tier: 'GOLD', division: 'IV' })).toBe(
      false,
    )
  })

  it('is not a promotion when nothing moved', () => {
    expect(isPromotion({ tier: 'GOLD', division: 'II' }, { tier: 'GOLD', division: 'II' })).toBe(
      false,
    )
  })

  it('never congratulates a player on the first snapshot ever taken', () => {
    expect(isPromotion(null, { tier: 'CHALLENGER', division: 'I' })).toBe(false)
  })

  it('labels a rank for display', () => {
    expect(rankLabel({ tier: 'PLATINUM', division: 'II' })).toBe('Platinum II')
  })

  it('covers every tier and division Riot uses', () => {
    expect(TIERS).toHaveLength(10)
    expect(DIVISIONS).toEqual(['IV', 'III', 'II', 'I'])
    for (const tier of TIERS) {
      expect(rankValue({ tier, division: 'I' })).not.toBeNull()
    }
  })
})

describe('multi-kill detection', () => {
  it('finds a pentakill', () => {
    expect(multiKillOf({ pentaKills: 1, quadraKills: 0 })).toBe('PENTAKILL')
  })

  it('finds a quadrakill', () => {
    expect(multiKillOf({ pentaKills: 0, quadraKills: 1 })).toBe('QUADRAKILL')
  })

  it('calls a penta a penta even when Riot also counted a quadra', () => {
    expect(multiKillOf({ pentaKills: 1, quadraKills: 1 })).toBe('PENTAKILL')
  })

  it('finds nothing in an ordinary game', () => {
    expect(multiKillOf({ pentaKills: 0, quadraKills: 0 })).toBeNull()
  })
})

describe('records', () => {
  it('sets the first holder when nobody holds the record', () => {
    expect(beatsRecord(null, { value: 1 })).toBe(true)
  })

  it('needs a strictly better number, so matching it does not re-announce', () => {
    expect(beatsRecord({ value: 10 }, { value: 11 })).toBe(true)
    expect(beatsRecord({ value: 10 }, { value: 10 })).toBe(false)
    expect(beatsRecord({ value: 10 }, { value: 9 })).toBe(false)
  })

  it('shows scores with a decimal and counts as whole numbers', () => {
    // Avoid a .x5 tie, where binary floats make toFixed go either way.
    expect(formatRecordValue('HIGHEST_SCORE', 7.349)).toBe('7.3')
    expect(formatRecordValue('HIGHEST_SCORE', 7.351)).toBe('7.4')
    expect(formatRecordValue('MOST_KILLS', 19)).toBe('19')
    expect(formatRecordValue('LONGEST_WIN_STREAK', 4)).toBe('4')
  })
})

describe('win streaks', () => {
  const W = true
  const L = false

  it('finds the longest run of wins', () => {
    expect(longestWinStreak([W, W, L, W, W, W, L, W])).toBe(3)
  })

  it('counts the run a player is on right now', () => {
    expect(currentWinStreak([W, W, L, W, W])).toBe(2)
  })

  it('resets the current streak after a loss', () => {
    expect(currentWinStreak([W, W, W, L])).toBe(0)
  })

  it('is zero with no games', () => {
    expect(longestWinStreak([])).toBe(0)
    expect(currentWinStreak([])).toBe(0)
  })
})

describe('milestones', () => {
  const base = { mvps: 0, games: 0, champion: 'Jinx', won: false, hadWonChampionBefore: false }

  it('fires the MVP milestone at the tenth', () => {
    expect(milestonesReached({ ...base, mvps: MVP_MILESTONE }).map((hit) => hit.key)).toContain(
      'TENTH_MVP',
    )
    expect(
      milestonesReached({ ...base, mvps: MVP_MILESTONE - 1 }).map((hit) => hit.key),
    ).not.toContain('TENTH_MVP')
  })

  it('fires the game milestone at the hundredth', () => {
    expect(milestonesReached({ ...base, games: GAME_MILESTONE }).map((hit) => hit.key)).toContain(
      'HUNDREDTH_GAME',
    )
  })

  it('fires a first win on a champion, tagged with that champion', () => {
    const hits = milestonesReached({ ...base, won: true, champion: 'Lillia' })
    expect(hits).toEqual([{ key: 'FIRST_WIN_ON_CHAMPION', detail: 'Lillia' }])
  })

  it('does not fire a first win on a champion already won on', () => {
    expect(
      milestonesReached({ ...base, won: true, hadWonChampionBefore: true }),
    ).toEqual([])
  })

  it('does not fire a first win on a loss', () => {
    expect(milestonesReached({ ...base, won: false })).toEqual([])
  })

  it('folds the champion into the label', () => {
    expect(milestoneLabel({ key: 'FIRST_WIN_ON_CHAMPION', detail: 'Lillia' })).toBe(
      'First win on Lillia',
    )
    expect(milestoneLabel({ key: 'TENTH_MVP', detail: '' })).toBe('10th MVP')
  })
})

describe('signature champ', () => {
  it('needs enough games on the champion', () => {
    expect(
      signatureChamp([{ champion: 'Jinx', games: SIGNATURE_MIN_GAMES - 1, avgScore: 9 }]),
    ).toBeNull()
  })

  it('picks the best average among champions that qualify', () => {
    const pick = signatureChamp([
      { champion: 'Jinx', games: 9, avgScore: 6.2 },
      { champion: 'Lillia', games: 5, avgScore: 7.8 },
      { champion: 'Rengar', games: 2, avgScore: 9.9 },
    ])

    expect(pick?.champion).toBe('Lillia')
  })

  it('is null for a player with no games', () => {
    expect(signatureChamp([])).toBeNull()
  })
})
