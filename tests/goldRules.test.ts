import { describe, expect, it } from 'vitest'
import { donnieBarLines, donnieBestLines, donnieGameLines, donnieRoadLines } from '../src/discord/embeds.ts'
import { donnieStats, goldSteps, recentForm, roadToGold, soloForm } from '../src/features/goldRules.ts'

const at = (day: number, tier: string, division: string, lp: number) => ({
  tier, division, lp, capturedAt: new Date(Date.UTC(2026, 11, day)),
})

describe('the road to Gold', () => {
  it('counts the LP left across divisions', () => {
    expect(roadToGold([at(1, 'SILVER', 'I', 58)])).toMatchObject({ rank: 'Silver I', lp: 58, toGo: 42 })
    expect(roadToGold([at(1, 'SILVER', 'III', 97)])?.toGo).toBe(203)
    expect(roadToGold([at(1, 'BRONZE', 'I', 90)])?.toGo).toBe(410)
  })

  it('is finished at Gold and stays finished above it', () => {
    expect(roadToGold([at(1, 'GOLD', 'IV', 0)])).toMatchObject({ toGo: 0, progress: 1 })
    expect(roadToGold([at(1, 'PLATINUM', 'II', 40)])).toMatchObject({ toGo: 0, progress: 1 })
  })

  it('measures progress through Silver, and starts it at zero from below', () => {
    expect(roadToGold([at(1, 'SILVER', 'II', 0)])?.progress).toBe(0.5)
    expect(roadToGold([at(1, 'BRONZE', 'IV', 0)])?.progress).toBe(0)
  })

  it('shows LP gained since the first rank on record, and never LP lost', () => {
    const [start, up] = [at(1, 'SILVER', 'II', 81), at(9, 'SILVER', 'I', 58)]
    expect(roadToGold([start, up])?.climbed).toEqual({ lp: 77, since: start.capturedAt })
    expect(roadToGold([up, start])?.climbed).toBeNull()
    expect(roadToGold([start])?.climbed).toBeNull()
  })

  it('has nothing to say without a rank it knows', () => {
    expect(roadToGold([])).toBeNull()
    expect(roadToGold([at(1, 'WOOD', 'IV', 5)])).toBeNull()
  })
})

describe('what /donnie says', () => {
  const road = (...history: Parameters<typeof roadToGold>[0]) => roadToGold(history)
  const game = (win: boolean, score = 4.1, champion = 'Ashe') => ({
    champion, championTag: champion, win, kills: 9, deaths: 6, assists: 7, score, startedAt: new Date(0),
  })

  it('leads with the LP left, and gets louder as it runs out', () => {
    const said = (lp: number, division = 'I') => donnieRoadLines(road(at(1, 'SILVER', division, lp))).join('\n')
    expect(said(58)).toContain('# 42 LP TO GOLD')
    expect(said(20, 'III')).toContain('THE CLIMB IS ON')
    expect(said(10)).toContain('ONE DIVISION LEFT')
    expect(said(58)).toContain('THE FINAL STRETCH')
    expect(said(85)).toContain('MATCH POINT')
    expect(donnieRoadLines(road(at(1, 'GOLD', 'IV', 3))).join('\n')).toContain('DONNIE IS GOLD')
  })

  it('never shows a full bar before he is there', () => {
    expect(donnieBarLines(road(at(1, 'SILVER', 'I', 99)))[0]).toContain('▱')
    expect(donnieBarLines(road(at(1, 'GOLD', 'IV', 3)))[0]).not.toContain('▱')
    expect(donnieBarLines(null)).toEqual([])
  })

  it('gives the impact quote to his best game on record', () => {
    const { best } = soloForm([game(true, 5.6, 'MonkeyKing'), game(false, 4.1), game(true, 5.2)])
    const [heading, line] = donnieBestLines(best)
    expect(heading).toContain('its called impact')
    expect(line).toContain('Best game: Wukong')
    expect(donnieBestLines(soloForm([]).best)).toEqual([])
  })

  it('counts wins and win streaks, and never losses', () => {
    const lines = (results: boolean[]) => {
      const games = results.map((win) => game(win))
      return donnieGameLines({ games: [...games].reverse(), form: soloForm(games) })
    }
    expect(lines([false, true, true]).slice(0, 2)).toEqual(['### “flow.”', '2 wins in his last 3 · 2 in a row'])

    const quiet = lines([false, false])
    expect(quiet).toHaveLength(3)
    expect(quiet.join('\n')).not.toMatch(/loss|lost|0 wins/i)
    expect(lines([])).toEqual(['No Solo/Duo games yet.'])
  })
})

describe('the stairs to Gold', () => {
  const standing = (tier: string, division: string, lp: number) => {
    const steps = goldSteps(roadToGold([at(1, tier, division, lp)])!)
    expect(steps.filter((step) => step.standing)).toHaveLength(1)
    return steps
  }

  it('fills the steps behind him and part of the one he is on', () => {
    const steps = standing('SILVER', 'I', 58)
    expect(steps.map((step) => step.label)).toEqual(['Silver IV', 'III', 'II', 'I', 'GOLD'])
    expect(steps.slice(0, 3).map((step) => step.filled)).toEqual([1, 1, 1])
    expect(steps[3]).toMatchObject({ standing: true })
    expect(steps[3]?.filled).toBeCloseTo(0.58)
    expect(steps[4]).toMatchObject({ filled: 0, standing: false })
  })

  it('puts him on the first step from below Silver, and on the last at Gold', () => {
    expect(standing('BRONZE', 'II', 50)[0]).toMatchObject({ filled: 0, standing: true })
    expect(standing('GOLD', 'IV', 0)[4]).toMatchObject({ filled: 1, standing: true })
    expect(standing('PLATINUM', 'I', 0)[4]).toMatchObject({ standing: true })
  })
})

describe('his numbers', () => {
  const played = (champion: string, ...results: boolean[]) =>
    results.map((win) => ({ champion, win, kills: 1, deaths: 1, assists: 1, score: 5, startedAt: new Date(0) }))

  it('are wins, his best champion and his longest streak', () => {
    const form = soloForm([...played('Yasuo', true, true, true, false), ...played('Ashe', true)])
    expect(donnieStats(form)).toEqual([
      { value: '4', label: 'wins in 5' },
      { value: '3–1', label: 'on Yasuo' },
      { value: '3', label: 'best win streak' },
    ])
  })

  it('leave out whatever is not going his way', () => {
    const rough = soloForm([...played('Yasuo', false, false, false, true), ...played('Ashe', false, true)])
    expect(rough.mostPlayed).toBe('Yasuo')
    expect(donnieStats(rough)).toEqual([{ value: '2', label: 'wins' }])
    expect(donnieStats(soloForm(played('Yasuo', false)))).toEqual([])
    expect(donnieStats(soloForm([]))).toEqual([])
    expect(recentForm(played('Yasuo', false, false), 0)).toBe('')
  })

  it('name a champion he wins on, even when he plays another one more', () => {
    const form = soloForm([...played('Yasuo', false, false, false, true), ...played('Ashe', true, true, false)])
    expect(form.ally).toEqual({ champion: 'Ashe', wins: 2, losses: 1 })
  })
})
