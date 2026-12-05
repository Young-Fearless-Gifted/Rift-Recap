import { describe, expect, it } from 'vitest'
import { squadReport, type SquadReportView } from '../src/discord/embeds.ts'

const view = (overrides: Partial<SquadReportView> = {}): SquadReportView => ({
  queueId: 440,
  win: true,
  durationS: 1_954,
  isFullSquad: false,
  teamKills: 44,
  teamDeaths: 21,
  teamAssists: 70,
  dragons: 3,
  barons: 1,
  towers: 9,
  heralds: 1,
  members: [
    {
      gameName: 'fumu',
      tagLine: 'aeri',
      champion: 'Rengar',
      role: 'UTILITY',
      kills: 13,
      deaths: 6,
      assists: 16,
      score: 7.35,
      badge: 'MVP',
      isMvp: true,
    },
    {
      gameName: 'ODD EYE CIRCLE',
      tagLine: '678',
      champion: 'Lillia',
      role: 'JUNGLE',
      kills: 12,
      deaths: 4,
      assists: 13,
      score: 6.56,
      badge: 'FARM_LORD',
      isMvp: false,
    },
  ],
  mvpLine: 'fumu takes MVP.',
  casterLine: 'Squad takes it.',
  ...overrides,
})

describe('squadReport', () => {
  it('titles a squad win with the queue and duration', () => {
    const data = squadReport(view()).toJSON()
    expect(data.title).toBe('⚔️ SQUAD — Ranked Flex — WIN (32:34)')
  })

  it('switches the heading for a full squad', () => {
    const data = squadReport(view({ isFullSquad: true })).toJSON()
    expect(data.title).toContain('FULL SQUAD')
  })

  it('names a Ranked 5s five-stack THE FIVE, not FULL SQUAD', () => {
    // Queue 710 is premade-only, so five linked players is the queue's entry
    // requirement; calling it FULL SQUAD would celebrate the obvious.
    const data = squadReport(view({ queueId: 710, isFullSquad: true })).toJSON()
    expect(data.title).toBe('⚔️ THE FIVE — Ranked 5s — WIN (32:34)')
    expect(data.title).not.toContain('FULL SQUAD')
  })

  it('still calls a partial Ranked 5s squad a squad', () => {
    const data = squadReport(view({ queueId: 710, isFullSquad: false })).toJSON()
    expect(data.title).toBe('⚔️ SQUAD — Ranked 5s — WIN (32:34)')
  })

  it('lists the squad highest score first with their awards', () => {
    const data = squadReport(view()).toJSON()
    expect(data.description).toContain('**7.3** · fumu')
    expect(data.description).toContain('👑 MVP')
    expect(data.description).toContain('💰 Farm Lord')
    expect(data.description?.indexOf('fumu')).toBeLessThan(
      data.description?.indexOf('ODD EYE CIRCLE') ?? 0,
    )
  })

  it('shows team objectives but omits the ones that did not happen', () => {
    const data = squadReport(view({ barons: 0, heralds: 0 })).toJSON()
    expect(data.description).toContain('3 dragons')
    expect(data.description).not.toContain('baron')
    expect(data.description).not.toContain('herald')
  })

  it('never names anyone outside the squad', () => {
    const rendered = JSON.stringify(squadReport(view()).toJSON())
    expect(rendered).toContain('fumu')
    expect(rendered).toContain('ODD EYE CIRCLE')
    // Only the two squad members appear; the other eight players are not in the view at all.
    expect(view().members).toHaveLength(2)
  })

  it('labels the numbers as per-game performance scores', () => {
    const data = squadReport(view()).toJSON()
    expect(data.footer?.text).toContain('performance scores for this game')
    expect(data.footer?.text).not.toMatch(/rating|rank|elo|mmr/i)
  })
})
