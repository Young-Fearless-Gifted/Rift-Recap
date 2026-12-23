import { describe, expect, it } from 'vitest'
import {
  DIVISIONS,
  MILESTONE_LADDERS,
  SIGNATURE_MIN_GAMES,
  TIERS,
  announcesRecord,
  beatsRecord,
  careerRecordDate,
  currentWinStreak,
  firstToMost,
  firstToStreak,
  formatRecordValue,
  isPromotion,
  longestWinStreak,
  milestoneLabel,
  nextMilestoneLabel,
  nextRungs,
  milestonesReached,
  multiKillOf,
  rankLabel,
  rankValue,
  signatureChamp,
  topMilestones,
  type RecordKey,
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

  const climbed = (key: RecordKey, value: number, previous: number | null, newHolder = false) =>
    announcesRecord({ key, value, previous, newHolder })

  it('announces the games record only when it crosses a multiple of ten', () => {
    // The two cards that prompted this: 37, then 38 half an hour later.
    expect(climbed('MOST_GAMES', 37, 36)).toBe(false)
    expect(climbed('MOST_GAMES', 38, 37)).toBe(false)
    expect(climbed('MOST_GAMES', 40, 39)).toBe(true)
    // A jump that skips the round number still crosses it.
    expect(climbed('MOST_GAMES', 42, 38)).toBe(true)
    expect(climbed('MOST_GAMES', 7, null)).toBe(false)
    expect(climbed('MOST_GAMES', 10, null)).toBe(true)
  })

  it('stays quiet when two players trade the games record back and forth', () => {
    expect(climbed('MOST_GAMES', 26, 25, true)).toBe(false)
  })

  it('announces MVPs and win streaks every five, not every one', () => {
    expect(climbed('LONGEST_WIN_STREAK', 6, 5)).toBe(false)
    expect(climbed('LONGEST_WIN_STREAK', 10, 9)).toBe(true)
    expect(climbed('MOST_MVPS', 13, 12)).toBe(false)
    expect(climbed('MOST_MVPS', 15, 14)).toBe(true)
  })

  it('announces MVPs and win streaks when someone new takes the record', () => {
    expect(climbed('LONGEST_WIN_STREAK', 7, 6, true)).toBe(true)
    expect(climbed('MOST_MVPS', 9, 8, true)).toBe(true)
  })

  it('announces a single-game best every time it is beaten', () => {
    expect(climbed('MOST_KILLS', 21, 20)).toBe(true)
    expect(climbed('HIGHEST_SCORE', 9.6, 9.5)).toBe(true)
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

describe('the date of a running total', () => {
  const day = (n: number) => new Date(Date.UTC(2026, 11, n))
  const game = (n: number, win: boolean, isMvp = false) => ({ startedAt: day(n), win, isMvp })
  const games = [game(1, true, true), game(2, true), game(3, false), game(4, true, true), game(5, true), game(6, true), game(7, true)]

  it('is the game that reached the number, not the latest one', () => {
    expect(careerRecordDate('MOST_GAMES', 7, games)).toEqual(day(7))
    expect(careerRecordDate('MOST_MVPS', 2, games)).toEqual(day(4))
    expect(careerRecordDate('LONGEST_WIN_STREAK', 2, games)).toEqual(day(2))
    expect(careerRecordDate('LONGEST_WIN_STREAK', 4, games)).toEqual(day(7))
  })

  it('is unknown when the stored games do not add up to the record', () => {
    expect(careerRecordDate('MOST_GAMES', 8, games)).toBeNull()
    expect(careerRecordDate('MOST_MVPS', 3, games)).toBeNull()
    expect(careerRecordDate('LONGEST_WIN_STREAK', 5, games)).toBeNull()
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

  it('labels each family in its own words', () => {
    expect(milestoneLabel({ key: 'GAMES_PLAYED', detail: '100' })).toBe('100 ranked games')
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

describe('next milestone', () => {
  it('names the rung after this one', () => {
    expect(nextMilestoneLabel({ key: 'CHAMPION_POOL', detail: '5' })).toBe('Won on 10 champions')
    expect(nextMilestoneLabel({ key: 'MVP_COUNT', detail: '1' })).toBe('5 MVPs')
  })

  it('has nothing to say at the top of a ladder', () => {
    expect(nextMilestoneLabel({ key: 'GAMES_PLAYED', detail: '1000' })).toBeNull()
  })
})

describe('the next rung on every ladder', () => {
  it('puts the nearest milestone first', () => {
    expect(nextRungs({ games: 54, mvps: 4, championsWonOn: 11 })).toEqual([
      { label: '5 MVPs', have: 4, need: 5 },
      { label: 'Won on 20 champions', have: 11, need: 20 },
      { label: '100 ranked games', have: 54, need: 100 },
    ])
  })

  it('leaves out a ladder that is finished', () => {
    const rungs = nextRungs({ games: 1_000, mvps: 100, championsWonOn: 74 })
    expect(rungs.map((rung) => rung.label)).toEqual(['Won on 75 champions'])
  })
})

describe('who has the most', () => {
  it('goes to the highest count, and on a tie to whoever got there first', () => {
    expect(firstToMost(['a', 'b', 'b'])).toEqual({ puuid: 'b', value: 2 })
    expect(firstToMost(['b', 'a', 'b', 'a'])).toEqual({ puuid: 'b', value: 2 })
    expect(firstToMost([])).toBeNull()
  })
})

describe('who has the longest win streak', () => {
  const games = (...played: string[]) => played.map((game) => ({ puuid: game[0]!, win: game[1] === 'W' }))

  it('counts each player on their own, and gives a tie to whoever got there first', () => {
    expect(firstToStreak(games('aW', 'bW', 'aW', 'bW'))).toEqual({ puuid: 'a', value: 2 })
    expect(firstToStreak(games('aW', 'aL', 'aW', 'bW', 'bW'))).toEqual({ puuid: 'b', value: 2 })
  })

  it('has nobody without a win', () => {
    expect(firstToStreak(games('aL', 'bL'))).toBeNull()
  })
})
