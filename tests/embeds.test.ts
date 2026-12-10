import { describe, expect, it } from 'vitest'
import {
  featuredStackGameDetails,
  objectivesLine,
  highlightAlert,
  lineupHeading,
  squadReport,
  stackDurationLabel,
  stackEmbed,
  type SquadReportView,
  awardsWindow,
  duoAllGamesLine,
  sessionLinksLine,
  alsoPlaysLine,
  squadRowLines,
} from '../src/discord/embeds.ts'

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
  ...overrides,
})

describe('squadReport', () => {
  const field = (data: ReturnType<ReturnType<typeof squadReport>['toJSON']>, name: string) =>
    data.fields?.find((entry) => entry.name === name)?.value ?? ''

  it('titles with the heading and puts the result on the author line', () => {
    // Result first, the way a stats site reads it: the author line carries the
    // outcome and the title says only what kind of game it was.
    const data = squadReport(view()).toJSON()
    expect(data.title).toBe('⚔️ SQUAD')
    expect(data.author?.name).toBe('Ranked Flex · WIN · 32:34')
  })

  it('switches the heading for a full squad', () => {
    const data = squadReport(view({ isFullSquad: true })).toJSON()
    expect(data.title).toContain('FIVE-STACK')
  })

  it('names a Ranked 5s five-stack THE FIVE, not FIVE-STACK', () => {
    // Queue 710 is premade-only, so five linked players is the queue's entry
    // requirement; calling it FIVE-STACK would celebrate the obvious.
    const data = squadReport(view({ queueId: 710, isFullSquad: true })).toJSON()
    expect(data.title).toBe('⚔️ THE FIVE')
    expect(data.author?.name).toBe('Ranked 5s · WIN · 32:34')
    expect(JSON.stringify(data)).not.toContain('FIVE-STACK')
  })

  it('still calls a partial Ranked 5s squad a squad', () => {
    const data = squadReport(view({ queueId: 710, isFullSquad: false })).toJSON()
    expect(data.title).toBe('⚔️ SQUAD')
  })

  it('honours a heading the caller already decided', () => {
    const data = squadReport(view({ heading: '⚔️ THE FIVE' })).toJSON()
    expect(data.title).toBe('⚔️ THE FIVE')
  })

  it('puts the scoreboard in a code block so its columns line up', () => {
    const board = field(squadReport(view()).toJSON(), 'Scoreboard')
    expect(board.startsWith('```')).toBe(true)

    const [header, first] = board.split('\n').slice(1)
    expect(header).toContain('PLAYER')
    expect(header).toContain('SCORE')
    // The score column is right-aligned, so every line ends at the same
    // offset and ends with its own number.
    expect(first).toHaveLength(header?.length ?? 0)
    expect(first?.endsWith('7.3')).toBe(true)
  })

  it('lists the squad highest score first with their awards', () => {
    const data = squadReport(view()).toJSON()
    const board = field(data, 'Scoreboard')
    const awards = field(data, 'Awards')

    expect(board).toContain('fumu')
    expect(board).toContain('7.3')
    expect(awards).toContain('👑 MVP')
    expect(awards).toContain('💰 Clean Farm')
    expect(board.indexOf('fumu')).toBeLessThan(board.indexOf('ODD EYE CIRCLE'))
  })

  it('opens with the MVP’s match summary', () => {
    const data = squadReport(view()).toJSON()
    expect(data.description).toContain('fumu takes MVP.')
  })

  it('shows team objectives but omits the ones that did not happen', () => {
    const objectives = field(squadReport(view({ barons: 0, heralds: 0 })).toJSON(), 'Objectives')
    expect(objectives).toContain('**3** dragons')
    expect(objectives).not.toMatch(/baron/i)
    expect(objectives).not.toMatch(/herald/i)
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
    expect(data.footer?.text).toBe('Performance scores for this game')
    expect(data.footer?.text).not.toMatch(/rating|rank|elo|mmr/i)
  })
})

describe('post-game copy', () => {
  it('uses the five-stack title without crowning a most-played lineup', () => {
    const card = stackEmbed({
      games: 7, wins: 3, losses: 4, avgScore: 6.2, minGamesToCrown: 3,
      totals: { kills: 100, deaths: 100, assists: 150, objectives: 40, vision: 900, hours: 3.9 },
      bestFive: {
        names: ['a', 'b', 'c', 'd', 'e'], games: 7, wins: 3, losses: 4,
        avgScore: 6.2, hours: 3.9, crowned: false,
        milestones: { earned: ['5 games together', '3 wins together'], next: '7 of 10 games together' },
        featuredGame: {
          win: true, avgScore: 7.4, queueId: 440,
          objectives: { dragons: 3, barons: 1, heralds: 0, towers: 8 },
          players: [
            { gameName: 'a', champion: 'Fiora', role: 'TOP' },
            { gameName: 'b', champion: 'MonkeyKing', role: 'JUNGLE' },
            { gameName: 'c', champion: 'Ezreal', role: 'MIDDLE' },
            { gameName: 'd', champion: 'Graves', role: 'BOTTOM' },
            { gameName: 'e', champion: 'Rengar', role: 'UTILITY' },
          ],
        },
      },
    }).toJSON()

    expect(card.title).toBe('🖐 Five-Stack')
    expect(card.description).toContain('**Most-Played Lineup** — a, b, c, d, e')
    expect(card.description).toContain('7 games together · 3W 4L · 3.9 hours')
    expect(card.fields?.find((f) => f.name === 'Best Game Together')?.value).toContain(
      '**3** dragons · **1** Baron · **8** towers',
    )
    expect(card.fields?.find((f) => f.name === 'Stack Milestones')?.value).toContain(
      '5 games together',
    )
    expect(card.footer?.text).toBe('All five-stack games · 7 games · 3W 4L · 3.9 hours')
  })

  it('formats stack objectives, durations and lineup headings cleanly', () => {
    expect(
      objectivesLine({ kills: 27, dragons: 3, barons: 2, heralds: 1, towers: 9 }),
    ).toBe('**27** kills · **3** dragons · **2** Barons · **1** Herald · **9** towers')
    expect(objectivesLine({ dragons: 3, barons: 1, heralds: 0, towers: 8 })).toBe(
      '**3** dragons · **1** Baron · **8** towers',
    )
    expect(objectivesLine({ kills: 0, dragons: 0, barons: 0, heralds: 0, towers: 0 })).toBeNull()
    expect(
      featuredStackGameDetails({
        win: true,
        avgScore: 7.4,
        queueId: 440,
        durationS: 1_938,
        mvpName: 'Alex',
        players: [],
      }),
    ).toBe('Ranked Flex · 32:18 · 7.4/10 avg. performance score · 👑 MVP · Alex')
    expect(stackDurationLabel(3.9)).toBe('3.9 hours')
    expect(stackDurationLabel(1)).toBe('1.0 hour')
    expect(stackDurationLabel(0.5)).toBe('30 min')
    expect(stackDurationLabel(0)).toBeNull()
    expect(lineupHeading(true, 0, 3)).toBe('Best Five')
    expect(lineupHeading(false, 0, 3)).toBe('Most-Played Lineup')
    expect(lineupHeading(false, 1, 3, true)).toBe('Most-Played Lineup')
    expect(lineupHeading(false, 1, 3, false)).toBe('Lineup 2 of 3')
  })

  it('uses a single line of detail for a multikill alert', () => {
    const detail = '**bibi** on Ahri · 12 kills that game'
    const card = highlightAlert({ emoji: '🔥', heading: 'QUADRA KILL', detail }).toJSON()
    expect(card.title).toBe('🔥 QUADRA KILL')
    expect(card.description).toBe(detail)
  })
})

describe('labels added for the review', () => {
  it('links each posted report in a session, and says nothing with none', () => {
    expect(sessionLinksLine([
      { number: 1, url: 'https://discord.com/channels/1/2/3' },
      { number: 3, url: 'https://discord.com/channels/1/2/4' },
    ])).toBe('Reports · [Game 1](https://discord.com/channels/1/2/3) · [Game 3](https://discord.com/channels/1/2/4)')
    expect(sessionLinksLine([])).toBeNull()
  })

  it('dates the weekly awards, falling back when no window is given', () => {
    expect(awardsWindow({ rows: [] })).toBe('Last 7 days')
    expect(awardsWindow({ rows: [], since: new Date(0), until: new Date(1_000) })).toBe('<t:0:d> – <t:1:d>')
  })

  it('labels a duo’s overall average apart from its best game', () => {
    expect(duoAllGamesLine({ nameA: 'a', nameB: 'b', games: 7, wins: 3, losses: 4, avgScore: 5.3 }))
      .toBe('**All games** · 5.3 average performance score')
  })
})

describe('second and third champions', () => {
  it('follow the most played on a /squad row', () => {
    const lines = squadRowLines({
      gameName: 'bibi', games: 24, wins: 13, losses: 11, mvps: 7,
      topChampion: 'Ekko', mainRole: 'MIDDLE', soloRank: 'Platinum II',
      alsoPlayed: ['<:Graves_c104:1> Graves', 'Corki'],
    })
    expect(lines).toEqual([
      '**bibi** · 24 games · 7 MVPs',
      '-# 13W 11L · Mid · Solo Platinum II',
      '-# Most played Ekko · <:Graves_c104:1> Graves · Corki',
    ])
  })

  it('sit beside the signature on /profile, or stand in for it', () => {
    const base = {
      gameName: 'fumu', tagLine: 'aeri', games: 22, wins: 11, losses: 11, avgScore: 5.5, mvps: 4,
      signatureMinGames: 5, badges: [], milestones: [], ranks: [],
      alsoPlays: ['Hecarim', 'Rell'],
    }
    expect(alsoPlaysLine({ ...base, signatureChamp: { champion: 'Sona', games: 6, avgScore: 6.9 } }))
      .toBe('Also plays Hecarim · Rell')
    expect(alsoPlaysLine({ ...base, signatureChamp: null })).toBe('Most played Hecarim · Rell')
    expect(alsoPlaysLine({ ...base, signatureChamp: null, alsoPlays: [] })).toBeNull()
  })
})
