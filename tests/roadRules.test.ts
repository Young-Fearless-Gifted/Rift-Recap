import { describe, expect, it } from 'vitest'
import { roadBarLines, roadBestLines, roadGameLines, roadLines } from '../src/discord/embeds.ts'
import {
  DONNIE_QUOTES, nextGoal, recentForm, roadStats, roadTo, soloForm, type RankMoment,
} from '../src/features/roadRules.ts'

const at = (day: number, tier: string, division: string, lp: number): RankMoment => ({
  tier, division, lp, capturedAt: new Date(Date.UTC(2026, 11, day)),
})
/** Donnie's road: always through Silver, wherever he is standing. */
const toGold = (...history: RankMoment[]) => roadTo('GOLD', history, 'SILVER')

describe('the road to a rank', () => {
  it('counts the LP left across divisions', () => {
    expect(toGold(at(1, 'SILVER', 'I', 58))).toMatchObject({ rank: 'Silver I', lp: 58, toGo: 42 })
    expect(toGold(at(1, 'SILVER', 'III', 97))?.toGo).toBe(203)
    expect(toGold(at(1, 'BRONZE', 'I', 90))?.toGo).toBe(410)
  })

  it('is finished at the goal, and stays finished above it', () => {
    expect(toGold(at(1, 'GOLD', 'IV', 0))).toMatchObject({ toGo: 0, progress: 1 })
    expect(toGold(at(1, 'PLATINUM', 'II', 40))).toMatchObject({ toGo: 0, progress: 1 })
  })

  it('stays finished after a drop, because he did it', () => {
    const [there, back] = [at(1, 'GOLD', 'IV', 1), at(3, 'SILVER', 'I', 76)]
    expect(toGold(there, back)).toMatchObject({ toGo: 0, progress: 1, reachedAt: there.capturedAt })
    expect(toGold(back)?.reachedAt).toBeNull()
  })

  it('measures progress through the tier, and starts it at zero from below', () => {
    expect(toGold(at(1, 'SILVER', 'II', 0))?.progress).toBe(0.5)
    expect(toGold(at(1, 'BRONZE', 'IV', 0))?.progress).toBe(0)
  })

  it('shows LP gained since the first rank on record, and never LP lost', () => {
    const [start, up] = [at(1, 'SILVER', 'II', 81), at(9, 'SILVER', 'I', 58)]
    expect(toGold(start, up)?.climbed).toEqual({ lp: 77, since: start.capturedAt })
    expect(toGold(up, start)?.climbed).toBeNull()
    expect(toGold(start)?.climbed).toBeNull()
  })

  it('has nothing to say without a rank it knows', () => {
    expect(toGold()).toBeNull()
    expect(toGold(at(1, 'WOOD', 'IV', 5))).toBeNull()
  })
})

describe('where /road is headed', () => {
  it('is the next tier up from the best they have been, so a drop never brings it down', () => {
    expect(nextGoal([at(1, 'GOLD', 'II', 20)])).toBe('PLATINUM')
    expect(nextGoal([at(1, 'PLATINUM', 'IV', 0), at(2, 'GOLD', 'I', 60)])).toBe('EMERALD')
    expect(nextGoal([at(1, 'CHALLENGER', 'I', 900)])).toBe('MASTER')
    expect(nextGoal([])).toBe('BRONZE')
  })
})

describe('what it says', () => {
  const said = (lp: number, division = 'I') =>
    roadLines({ owner: 'Donnie', goal: 'GOLD', voice: DONNIE_QUOTES, road: toGold(at(1, 'SILVER', division, lp)) }).join('\n')
  const game = (win: boolean, score = 5.1, champion = 'Ashe') => ({
    champion, championTag: champion, win, kills: 9, deaths: 6, assists: 7, score, startedAt: new Date(0),
  })

  it('leads with the LP left, and gets louder as it runs out', () => {
    expect(said(58)).toContain('# 42 LP TO GOLD')
    expect(said(20, 'III')).toContain('THE CLIMB IS ON')
    expect(said(10)).toContain('ONE DIVISION LEFT')
    expect(said(58)).toContain('THE FINAL STRETCH')
    expect(said(85)).toContain('MATCH POINT')
  })

  it('shouts his own words when he makes it, and plain ones for anyone else', () => {
    const road = toGold(at(1, 'GOLD', 'IV', 3))
    const his = roadLines({ owner: 'Donnie', goal: 'GOLD', voice: DONNIE_QUOTES, road }).join('\n')
    expect(his).toContain('HE DID IT')
    expect(his).toContain('DONNIE IS GOLD')
    const theirs = roadLines({ owner: 'fumu', goal: 'GOLD', voice: null, road }).join('\n')
    expect(theirs).toContain('MADE IT')
    expect(theirs).toContain('FUMU IS GOLD')
  })

  it('never shows a full bar before they are there', () => {
    expect(roadBarLines(toGold(at(1, 'SILVER', 'I', 99)))[0]).toContain('▱')
    expect(roadBarLines(toGold(at(1, 'GOLD', 'IV', 3)))[0]).not.toContain('▱')
    expect(roadBarLines(null)).toEqual([])
  })

  it('gives the impact quote to his best game on record, and only to his', () => {
    const { best } = soloForm([game(true, 5.6, 'MonkeyKing'), game(false, 4.1), game(true, 5.2)])
    const [heading, line] = roadBestLines(best, DONNIE_QUOTES)
    expect(heading).toContain('its called impact')
    expect(line).toContain('Best game: Wukong')
    expect(roadBestLines(best, null)).toEqual([line])
    expect(roadBestLines(soloForm([]).best, DONNIE_QUOTES)).toEqual([])
  })

  it('counts wins and win streaks, and never losses', () => {
    const lines = (results: boolean[]) => {
      const games = results.map((win) => game(win))
      return roadGameLines({ games: [...games].reverse(), form: soloForm(games), voice: DONNIE_QUOTES })
    }
    expect(lines([false, true, true]).slice(0, 2)).toEqual(['### “flow.”', '2 wins in the last 3 · 2 in a row'])

    const quiet = lines([false, false])
    expect(quiet).toHaveLength(3)
    expect(quiet.join('\n')).not.toMatch(/loss|lost|0 wins/i)
    expect(lines([])).toEqual(['No Solo/Duo games yet.'])
  })
})

describe('the stairs', () => {
  const standing = (road: ReturnType<typeof roadTo>) => {
    const steps = road!.steps
    expect(steps.filter((step) => step.standing)).toHaveLength(1)
    return steps
  }

  it('fill the steps behind them and part of the one they are on', () => {
    const steps = standing(toGold(at(1, 'SILVER', 'I', 58)))
    expect(steps.map((step) => step.label)).toEqual(['Silver IV', 'III', 'II', 'I', 'GOLD'])
    expect(steps.slice(0, 3).map((step) => step.filled)).toEqual([1, 1, 1])
    expect(steps[3]).toMatchObject({ standing: true })
    expect(steps[3]?.filled).toBeCloseTo(0.58)
    expect(steps[4]).toMatchObject({ filled: 0, standing: false })
  })

  it('put him on the first step from below Silver, and on the last at Gold', () => {
    expect(standing(toGold(at(1, 'BRONZE', 'II', 50)))[0]).toMatchObject({ filled: 0, standing: true })
    expect(standing(toGold(at(1, 'GOLD', 'IV', 0)))[4]).toMatchObject({ filled: 1, standing: true })
    expect(standing(toGold(at(1, 'PLATINUM', 'I', 0)))[4]).toMatchObject({ standing: true })
  })

  it('are whole tiers when the goal is more than one away', () => {
    const steps = standing(roadTo('DIAMOND', [at(1, 'GOLD', 'II', 0)]))
    expect(steps.map((step) => step.label)).toEqual(['Gold', 'Platinum', 'Emerald', 'DIAMOND'])
    expect(steps[0]).toMatchObject({ standing: true, filled: 0.5 })
  })
})

describe('their numbers', () => {
  const played = (champion: string, ...results: boolean[]) =>
    results.map((win) => ({ champion, win, kills: 1, deaths: 1, assists: 1, score: 5, startedAt: new Date(0) }))

  it('are wins, their best champion and their longest streak', () => {
    const form = soloForm([...played('Yasuo', true, true, true, false), ...played('Ashe', true)])
    expect(roadStats(form)).toEqual([
      { value: '4', label: 'wins in 5' },
      { value: '3–1', label: 'on Yasuo' },
      { value: '3', label: 'best win streak' },
    ])
  })

  it('leave out whatever is not going their way', () => {
    const rough = soloForm([...played('Yasuo', false, false, false, true), ...played('Ashe', false, true)])
    expect(rough.mostPlayed).toBe('Yasuo')
    expect(roadStats(rough)).toEqual([{ value: '2', label: 'wins' }])
    expect(roadStats(soloForm(played('Yasuo', false)))).toEqual([])
    expect(roadStats(soloForm([]))).toEqual([])
    expect(recentForm(played('Yasuo', false, false), 0)).toBe('')
  })

  it('name a champion they win on, even when they play another one more', () => {
    const form = soloForm([...played('Yasuo', false, false, false, true), ...played('Ashe', true, true, false)])
    expect(form.ally).toEqual({ champion: 'Ashe', wins: 2, losses: 1 })
  })
})
