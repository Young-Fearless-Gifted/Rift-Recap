import { describe, expect, it } from 'vitest'
import { donnieBarLines, donnieBestLines, donnieGameLines, donnieRoadLines } from '../src/discord/embeds.ts'
import { roadToGold } from '../src/features/goldRules.ts'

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

  it('gives the impact quote to his best recent game', () => {
    const [heading, best] = donnieBestLines([game(true), game(false, 5.6, 'Yasuo'), game(true, 5.2)])
    expect(heading).toContain('its called impact')
    expect(best).toContain('Yasuo')
    expect(donnieBestLines([])).toEqual([])
  })

  it('counts wins and win streaks, and never losses', () => {
    const [heading, form] = donnieGameLines({ games: [game(true), game(true), game(false)], winStreak: 2 })
    expect(heading).toContain('flow.')
    expect(form).toBe('**2 wins** in his last 3 · **2 in a row**')

    const quiet = donnieGameLines({ games: [game(false), game(false)], winStreak: 0 })
    expect(quiet).toHaveLength(3)
    expect(quiet.join('\n')).not.toMatch(/loss|lost|0 wins/i)
    expect(donnieGameLines({ games: [], winStreak: 0 })).toEqual(['No Solo/Duo games yet.'])
  })
})
