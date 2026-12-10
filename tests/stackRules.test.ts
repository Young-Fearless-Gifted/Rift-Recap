import { describe, expect, it } from 'vitest'
import {
  bestFive,
  bestRun,
  featuredLineupGame,
  lineupRecordsFrom,
  orderedLineups,
  stackMilestonesFor,
  stackMvps,
  weeklySquadLeadersFrom,
  stackSummaryFrom,
  stackTotals,
  type SquadAppearance,
} from '../src/features/duoRules.ts'

const FIVE = ['a', 'b', 'c', 'd', 'e']

/** One full-squad game, every member present. */
function game(
  matchId: string,
  win: boolean,
  extras: Partial<SquadAppearance> & { readonly day?: number; readonly mvp?: string } = {},
): SquadAppearance[] {
  const { day = 1, mvp, ...rest } = extras
  return FIVE.map((puuid) => ({
    matchId,
    puuid,
    win,
    score: 6,
    isFullSquad: true,
    champion: 'Ahri',
    kills: 5,
    deaths: 4,
    assists: 8,
    objectiveTakedowns: 2,
    visionScore: 20,
    isMvp: mvp === puuid,
    startedAt: new Date(Date.UTC(2026, 11, day)),
    durationS: 1_800,
    ...rest,
  }))
}

describe('the Best Five crown', () => {
  // listedDuos keeps pairs at or above an even record, because "the bottom of
  // a sorted list reads as a callout". The crown skipped that check and put
  // 3W 4L on a card as "Best Five" — five people named, worst number called
  // their best.
  it('is not given to a losing lineup', () => {
    const losing = [
      ...game('m1', true, { day: 1 }),
      ...game('m2', false, { day: 2 }),
      ...game('m3', false, { day: 3 }),
    ]

    // Directly: a lineup with enough games but a losing record wins no crown.
    expect(
      bestFive([{ puuids: FIVE, games: 3, wins: 1, losses: 2, avgScore: 6 }]),
    ).toBeNull()

    const summary = stackSummaryFrom(losing)
    expect(summary.crowned).toBe(false)
    // The lineup is still shown — it just is not called the best.
    expect(summary.lineup?.games).toBe(3)
    expect(summary.lineup?.wins).toBe(1)
  })

  it('is given once the lineup is at or above even', () => {
    const even = [
      ...game('m1', true, { day: 1 }),
      ...game('m2', true, { day: 2 }),
      ...game('m3', false, { day: 3 }),
    ]

    const summary = stackSummaryFrom(even)
    expect(summary.crowned).toBe(true)
    expect(summary.lineup?.wins).toBe(2)
  })

  it('still needs the game minimum', () => {
    const summary = stackSummaryFrom([...game('m1', true), ...game('m2', true)])

    expect(summary.crowned).toBe(false)
    expect(summary.lineup?.games).toBe(2)
  })
})

describe('what the stack has done together', () => {
  it('adds up every member but counts game length once', () => {
    const totals = stackTotals([...game('m1', true, { day: 1 }), ...game('m2', false, { day: 2 })])

    // Five players, two games.
    expect(totals.kills).toBe(50)
    expect(totals.assists).toBe(80)
    expect(totals.objectives).toBe(20)
    expect(totals.vision).toBe(200)
    // Two 30-minute games is one hour, not five hours — duration belongs to
    // the match, not to each player in it.
    expect(totals.hours).toBe(1)
  })

  it('counts the longest run of wins in the order played', () => {
    const run = bestRun([
      ...game('m3', true, { day: 3 }),
      ...game('m1', true, { day: 1 }),
      ...game('m4', false, { day: 4 }),
      ...game('m2', true, { day: 2 }),
    ])

    // Oldest first that is W W W L, so three.
    expect(run).toBe(3)
  })

  it('features the highest average win by the exact five', () => {
    const best = game('best', true, { day: 1, score: 7.5 })
    const louderStatline = game('less-balanced', true, { day: 2, score: 5 })
      .map((row) => row.puuid === 'a' ? { ...row, score: 10 } : row)
    const result = featuredLineupGame([
      ...best,
      ...louderStatline,
      ...game('latest-loss', false, { day: 3, score: 9.5 }),
    ], FIVE)

    expect(result?.avgScore).toBe(7.5)
    expect(result?.players[0]?.matchId).toBe('best')
    expect(result?.win).toBe(true)
  })

  it('uses the latest game as a fallback when the five have no wins', () => {
    const result = featuredLineupGame([
      ...game('high-score-loss', false, { day: 1, score: 8 }),
      ...game('most-recent-loss', false, { day: 2, score: 5 }),
    ], FIVE)

    expect(result?.win).toBe(false)
    expect(result?.players[0]?.matchId).toBe('most-recent-loss')
  })

  it('spreads MVPs without placing anyone last', () => {
    const mvps = stackMvps([
      ...game('m1', true, { day: 1, mvp: 'a' }),
      ...game('m2', true, { day: 2, mvp: 'a' }),
      ...game('m3', true, { day: 3, mvp: 'b' }),
    ])

    expect(mvps).toEqual([
      { puuid: 'a', mvps: 2 },
      { puuid: 'b', mvps: 1 },
    ])
    // Members with none are absent rather than ranked at the bottom.
    expect(mvps.some((row) => row.puuid === 'c')).toBe(false)
  })

  it('orders the featured exact five by actual role, with Top on the left', () => {
    const roles = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY']
    const champions = ['Fiora', 'MonkeyKing', 'Ezreal', 'Graves', 'Rengar']
    const latest = game('m2', true, { day: 2 }).map((player, i) => ({
      ...player, role: roles[i], champion: champions[i]!,
    }))
    const differentFive = game('m3', true, { day: 3, score: 9 }).map((player) =>
      player.puuid === 'e' ? { ...player, puuid: 'other' } : player,
    )
    const selected = featuredLineupGame([
      ...game('m1', true, { day: 1 }),
      ...latest,
      ...differentFive,
    ], FIVE)

    expect(selected?.players.map((player) => player.puuid)).toEqual(FIVE)
    expect(selected?.players.map((player) => player.champion)).toEqual(champions)
    expect(selected?.matchId).toBe('m2')
    expect(featuredLineupGame(latest, FIVE.slice(0, 4))).toBeNull()
  })

  it('tracks hours and best win streak per exact five-player lineup', () => {
    const variant = (matchId: string, win: boolean, day: number) =>
      game(matchId, win, { day, durationS: 2_400 }).map((row) =>
        row.puuid === 'e' ? { ...row, puuid: 'f' } : row,
      )

    const lineups = lineupRecordsFrom([
      ...game('m1', true, { day: 1, durationS: 1_800 }),
      ...game('m2', true, { day: 2, durationS: 1_800 }),
      ...variant('m3', false, 3),
      ...game('m4', true, { day: 4, durationS: 1_800 }),
    ])

    const main = lineups.find((lineup) => lineup.puuids.includes('e'))
    const alt = lineups.find((lineup) => lineup.puuids.includes('f'))

    // Three 30-minute games = 1.5 hours, and the other lineup's loss does not break main's streak.
    expect(main?.hours).toBeCloseTo(1.5)
    expect(main?.bestRun).toBe(3)
    expect(main?.lastPlayedAt).toEqual(new Date(Date.UTC(2026, 11, 4)))
    expect(alt?.hours).toBeCloseTo(2 / 3)
    expect(alt?.bestRun).toBe(0)
    expect(alt?.lastPlayedAt).toEqual(new Date(Date.UTC(2026, 11, 3)))
  })

  it('orders lineup variants with Best Five first and the rest by games played', () => {
    const altA = ['a', 'b', 'c', 'd', 'f']
    const altB = ['a', 'b', 'c', 'd', 'g']
    const records = [
      // Most played, but losing — uncrowned.
      { puuids: FIVE, games: 7, wins: 3, losses: 4, avgScore: 6.1, hours: 3.9, bestRun: 2 },
      // Fewer games, but >= 3 and winning — crowned Best Five.
      { puuids: altA, games: 4, wins: 3, losses: 1, avgScore: 6.8, hours: 2.1, bestRun: 3 },
      // Only 1 game together.
      { puuids: altB, games: 1, wins: 1, losses: 0, avgScore: 7.5, hours: 0.5, bestRun: 1 },
    ]

    expect(orderedLineups(records).map((row) => row.puuids[4])).toEqual(['f', 'e', 'g'])

    // Without a crowned Best Five, most-played leads and the rest follow by games played.
    const uncrowned = records.filter((row) => row.puuids[4] !== 'f')
    expect(orderedLineups(uncrowned).map((row) => row.puuids[4])).toEqual(['e', 'g'])
  })

  it('computes shared Stack Milestones and the next milestone rung', () => {
    expect(stackMilestonesFor({ games: 7, wins: 4, bestRun: 2 })).toEqual({
      earned: ['5 games together', '3 wins together'],
      next: '7 of 10 games together',
    })

    expect(stackMilestonesFor({ games: 7, wins: 4, bestRun: 3 })).toEqual({
      earned: ['5 games together', '3 wins together', '3 wins in a row'],
      next: '7 of 10 games together',
    })

    expect(stackMilestonesFor({ games: 2, wins: 1, bestRun: 1 })).toEqual({
      earned: ['First win together'],
      next: '2 of 5 games together',
    })

    expect(stackMilestonesFor({ games: 2, wins: 0, bestRun: 0 })).toEqual({
      earned: [],
      next: '2 of 5 games together',
    })

    expect(stackMilestonesFor({ games: 120, wins: 40, bestRun: 6 })).toEqual({
      earned: ['100 games together', '25 wins together', '5 wins in a row'],
      next: '40 of 50 wins together',
    })

    expect(stackMilestonesFor({ games: 120, wins: 60, bestRun: 10 })).toEqual({
      earned: ['100 games together', '50 wins together', '10 wins in a row'],
      next: null,
    })
  })

})

describe('weekly squad leaders', () => {
  it('picks one positive leader per stat using only matches with linked teammates', () => {
    const solo = game('solo', true, { mvp: 'a', visionScore: 99, csPerMinute: 12, assists: 50 }).slice(0, 1)
    const first = game('m1', true, { day: 3, mvp: 'b', csPerMinute: 8.6 }).slice(0, 2)
    const latest = game('m2', false, { day: 4, mvp: 'b', queueId: 440 }).slice(0, 2)
    const [a, b] = latest
    const leaders = weeklySquadLeadersFrom([
      ...solo,
      ...first,
      // Duplicate data must never count one game as two MVPs.
      first[1]!,
      { ...a!, champion: 'Sona', visionScore: 42 },
      { ...b!, champion: 'Braum', visionScore: 42, assists: 19 },
    ])

    expect(leaders).toEqual([
      // The portrait is the champion behind most of those MVPs.
      { stat: 'mvps', puuid: 'b', value: 2, champion: 'Ahri' },
      { stat: 'visionScore', puuid: 'a', value: 42, match: {
        champion: 'Sona', queueId: 440, startedAt: a!.startedAt,
      } },
      { stat: 'csPerMinute', puuid: 'a', value: 8.6, match: {
        champion: 'Ahri', queueId: undefined, startedAt: first[0]!.startedAt,
      } },
      { stat: 'assists', puuid: 'b', value: 19, match: {
        champion: 'Braum', queueId: 440, startedAt: b!.startedAt,
      } },
    ])
  })

  it('omits categories nobody earned', () => {
    const quietGame = game('m1', false, { visionScore: 0, assists: 0 })
    expect(weeklySquadLeadersFrom(quietGame)).toEqual([])
    expect(weeklySquadLeadersFrom([])).toEqual([])
  })
})

describe('damage share leader', () => {
  it('names the biggest share of team damage in a game played together', () => {
    const together = game('m9', true).slice(0, 2).map((row, i) => ({
      ...row, isFullSquad: false, damageShare: i === 0 ? 0.38 : 0.21,
    }))
    const leader = weeklySquadLeadersFrom(together).find((row) => row.stat === 'damageShare')
    expect(leader).toMatchObject({ puuid: 'a', value: 0.38 })
  })
})
