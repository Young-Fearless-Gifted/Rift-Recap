import { describe, expect, it } from 'vitest'
import {
  DIVISIONS,
  MILESTONE_LADDERS,
  SIGNATURE_MIN_GAMES,
  TIERS,
  beatsRecord,
  currentWinStreak,
  formatRecordValue,
  isPromotion,
  longestWinStreak,
  milestoneAnnouncement,
  milestoneLabel,
  milestonesReached,
  multiKillOf,
  rankLabel,
  rankValue,
  signatureChamp,
  topMilestones,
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
  const none = { games: 0, mvps: 0, championsWonOn: 0 }

  it('fires nothing below the first rung of every ladder', () => {
    expect(milestonesReached(none)).toEqual([])
  })

  it('fires a rung the moment it is reached', () => {
    expect(milestonesReached({ ...none, games: 10 })).toEqual([
      { key: 'GAMES_PLAYED', detail: '10' },
    ])
    expect(milestonesReached({ ...none, games: 9 })).toEqual([])
  })

  it('reports only the highest rung reached, so a backfill cannot burst', () => {
    // 300 games passes 10, 25, 50, 100 and 250. Only 250 is announced.
    expect(milestonesReached({ ...none, games: 300 })).toEqual([
      { key: 'GAMES_PLAYED', detail: '250' },
    ])
  })

  it('tracks each family independently', () => {
    expect(milestonesReached({ games: 60, mvps: 5, championsWonOn: 12 })).toEqual([
      { key: 'GAMES_PLAYED', detail: '50' },
      { key: 'MVP_COUNT', detail: '5' },
      { key: 'CHAMPION_POOL', detail: '10' },
    ])
  })

  it('never exceeds the last rung of a ladder', () => {
    const last = MILESTONE_LADDERS.GAMES_PLAYED.at(-1)!
    expect(milestonesReached({ ...none, games: last * 10 })).toEqual([
      { key: 'GAMES_PLAYED', detail: String(last) },
    ])
  })

  it('reads every ladder bottom to top, so a rung is never skipped over', () => {
    for (const [key, ladder] of Object.entries(MILESTONE_LADDERS)) {
      for (const rung of ladder) {
        const counts = {
          games: key === 'GAMES_PLAYED' ? rung : 0,
          mvps: key === 'MVP_COUNT' ? rung : 0,
          championsWonOn: key === 'CHAMPION_POOL' ? rung : 0,
        }
        expect(milestonesReached(counts)).toContainEqual({ key, detail: String(rung) })
      }
    }
  })

  it('reads as a noun phrase inside a caster line', () => {
    // The card label is a heading; this one lands mid-sentence. Shipping the
    // heading into the template produced "bibi hits Won on 5 champions".
    const templates = [
      (l: string) => `bibi just reached ${l}. That is a milestone.`,
      (l: string) => `Milestone unlocked: bibi, ${l}.`,
      (l: string) => `Put it on the board — bibi hits ${l}.`,
      (l: string) => `That is ${l} for bibi. One for the history books.`,
    ]

    for (const hit of [
      { key: 'GAMES_PLAYED' as const, detail: '100' },
      { key: 'MVP_COUNT' as const, detail: '1' },
      { key: 'MVP_COUNT' as const, detail: '25' },
      { key: 'CHAMPION_POOL' as const, detail: '5' },
    ]) {
      const phrase = milestoneAnnouncement(hit)

      // Nothing dropped mid-sentence may open with a capital, and nothing
      // may carry punctuation that ends the sentence early.
      expect(phrase[0], phrase).toBe(phrase[0]?.toLowerCase())
      expect(phrase, phrase).not.toMatch(/[.!?]/)

      // And it has to read as a thing, not an action: "hits won on 5
      // champions" is still wrong even in lower case.
      for (const template of templates) {
        expect(template(phrase), phrase).not.toMatch(/\b(hits|reached) (won|put|got|made)\b/)
      }
    }
  })

  it('says what each milestone is, in both forms', () => {
    expect(milestoneAnnouncement({ key: 'GAMES_PLAYED', detail: '100' })).toBe('100 tracked games')
    expect(milestoneAnnouncement({ key: 'MVP_COUNT', detail: '1' })).toBe('a first MVP')
    expect(milestoneAnnouncement({ key: 'CHAMPION_POOL', detail: '5' })).toBe('a 5-champion pool')
  })

  it('labels each family in its own words', () => {
    expect(milestoneLabel({ key: 'GAMES_PLAYED', detail: '100' })).toBe('100 tracked games')
    expect(milestoneLabel({ key: 'MVP_COUNT', detail: '1' })).toBe('First MVP')
    expect(milestoneLabel({ key: 'MVP_COUNT', detail: '25' })).toBe('25 MVPs')
    expect(milestoneLabel({ key: 'CHAMPION_POOL', detail: '20' })).toBe('Won on 20 champions')
  })
})

describe('what a profile lists', () => {
  it('keeps only the top rung of each family', () => {
    const rows = [
      { key: 'GAMES_PLAYED' as const, detail: '10' },
      { key: 'GAMES_PLAYED' as const, detail: '100' },
      { key: 'GAMES_PLAYED' as const, detail: '25' },
      { key: 'MVP_COUNT' as const, detail: '5' },
    ]

    expect(topMilestones(rows)).toEqual([
      { key: 'GAMES_PLAYED', detail: '100' },
      { key: 'MVP_COUNT', detail: '5' },
    ])
  })

  it('falls back to an earned MVP rung when the stored milestone exceeds the current total', () => {
    const rows = [
      { key: 'MVP_COUNT' as const, detail: '1' },
      { key: 'MVP_COUNT' as const, detail: '5' },
    ]
    expect(topMilestones(rows, 4)).toEqual([rows[0]])
    expect(topMilestones(rows, 5)).toEqual([rows[1]])
    expect(topMilestones(rows, 0)).toEqual([])
  })

  it('is capped at one line per family however long the history', () => {
    const rows = MILESTONE_LADDERS.GAMES_PLAYED.map((rung) => ({
      key: 'GAMES_PLAYED' as const,
      detail: String(rung),
    }))

    expect(topMilestones(rows)).toHaveLength(1)
  })

  it('leaves retired milestones off the card without dropping the rows', () => {
    // FIRST_WIN_ON_CHAMPION rows are real history and stay in the database.
    const rows = [
      { key: 'FIRST_WIN_ON_CHAMPION' as unknown as 'GAMES_PLAYED', detail: 'Lillia' },
      { key: 'MVP_COUNT' as const, detail: '1' },
    ]

    expect(topMilestones(rows)).toEqual([{ key: 'MVP_COUNT', detail: '1' }])
  })

  it('orders the families the same way every time', () => {
    const rows = [
      { key: 'CHAMPION_POOL' as const, detail: '5' },
      { key: 'MVP_COUNT' as const, detail: '1' },
      { key: 'GAMES_PLAYED' as const, detail: '10' },
    ]

    expect(topMilestones(rows).map((row) => row.key)).toEqual([
      'GAMES_PLAYED',
      'MVP_COUNT',
      'CHAMPION_POOL',
    ])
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
