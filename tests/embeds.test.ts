import { describe, expect, it } from 'vitest'
import {
  featuredStackGameDetails,
  objectivesLine,
  highlightAlert,
  nightStackLine,
  reportNotes,
  sessionPlayerLine,
  sessionRecapHeading,
  squadReport,
  stackDurationLabel,
  stackEmbed,
  statsTable,
  awardsNotes,
  awardsWindow,
  duoAllGamesLine,
  sessionLinksLine,
} from '../src/discord/embeds.ts'
import { lineupHeading } from '../src/features/duoRules.ts'
import { night, nightPlayer, report } from './factories.ts'

describe('squadReport', () => {
  const field = (data: ReturnType<ReturnType<typeof squadReport>['toJSON']>, name: string) =>
    data.fields?.find((entry) => entry.name.includes(name))?.value ?? ''

  it('titles with the group and puts the result on the author line', () => {
    const data = squadReport(report({ heading: 'FIVE-STACK' })).toJSON()
    expect(data.title).toBe('⚔️ FIVE-STACK')
    expect(data.author?.name).toBe('Ranked Flex · WIN · 32:34')
  })

  it('says where they came in Arena, and which mode it was', () => {
    const arena = squadReport(report({ queueId: 1700, win: false, placement: 6, durationS: 1_277 })).toJSON()
    expect(arena.author?.name).toBe('Arena · 6TH PLACE · 21:17')
  })

  it('tells the story of the game first, then what each friend did best', () => {
    const data = squadReport(report()).toJSON()
    expect(data.description).toBe('*They took 3 dragons and a Baron.*')
    expect(field(data, 'fumu — Rengar · Support')).toBe('13/6/16  ·  54 vision score\n-# MVP')
    expect(field(data, 'ODD EYE CIRCLE — Lillia · Jungle')).toBe('12/4/13  ·  7.1 CS a minute\n-# Clean Farm')
  })

  it('has no scores in it, and nobody is numbered', () => {
    const rendered = JSON.stringify(squadReport(report()).toJSON())
    expect(rendered).not.toMatch(/score of|\/10|performance|rating|elo|mmr|#1|1st/i)
  })

  it('shows team objectives but omits the ones that did not happen', () => {
    const objectives = field(squadReport(report({ barons: 0, heralds: 0 })).toJSON(), 'Objectives')
    expect(objectives).toContain('**3** dragons')
    expect(objectives).not.toMatch(/baron|herald/i)
  })

  it('names a card everyone earned together once, with the weekly goal under it', () => {
    expect(reportNotes(report({
      teamCard: { title: 'Never Surrender', names: ['a', 'b', 'c'] }, goal: { wins: 3, target: 5 },
    }))).toEqual(['**Never Surrender** for a, b and c', '-# Weekly goal: 3 of 5 wins together'])
    expect(reportNotes(report({ goal: { wins: 5, target: 5 } }))).toEqual(['-# Weekly goal done: 5 wins together'])
    expect(reportNotes(report())).toEqual([])
  })

  it('keeps everyone’s numbers in columns, narrow enough for a phone', () => {
    const lines = statsTable(report().members).split('\n').slice(1, -1)
    expect(new Set(lines.map((line) => line.length)).size).toBe(1)
    expect(lines[0]!.length).toBeLessThanOrEqual(42)
    // A long name is cut, never allowed to push the numbers along.
    expect(lines[2]).toMatch(/^ODD EYE CIR/)
  })
})

describe('the night’s recap in words', () => {
  it('says how many games and wins, and leaves a winless night at the games', () => {
    expect(sessionRecapHeading(night())).toBe('🌙 Night Recap · 3 games · 2 wins')
    expect(sessionRecapHeading(night({ wins: 0 }))).toBe('🌙 Night Recap · 3 games')
  })

  it('gives each stack its record and its modes, and hides a losing one', () => {
    const stack = { names: ['a', 'b'], games: 5, wins: 3, queueIds: [2400, 450] }
    expect(nightStackLine(stack)).toBe('**a + b** · 5 games · 3–2 · ARAM: Mayhem, ARAM')
    expect(nightStackLine({ ...stack, wins: 1 })).toBe('**a + b** · 5 games · 1 win · ARAM: Mayhem, ARAM')
    expect(nightStackLine({ ...stack, wins: 0 })).toBe('**a + b** · 5 games · ARAM: Mayhem, ARAM')
  })

  it('shows a player at their best, with the card they earned', () => {
    const card = { honor: { label: 'History', color: '#ffc90e' }, line: 'Record: 9.4 CS a minute' }
    expect(sessionPlayerLine(nightPlayer('a', { ...card, champions: ['Fiora', 'MonkeyKing'], isCarry: true }))).toBe(
      '**a** · 🌙 **Carry of the Night**\n**9/2/8** on Fiora · History · Record: 9.4 CS a minute\n-# 3 games on Fiora and Wukong',
    )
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

  it('dates the weekly awards, and mentions everyone who played but won none', () => {
    const week = { since: new Date(0), until: new Date(1_000), awards: [], goal: null }
    expect(awardsWindow(week)).toBe('<t:0:d> – <t:1:d>')
    expect(awardsNotes({ ...week, also: ['a', 'b'] })).toEqual(['-# Also on the Rift this week: a and b'])
    expect(awardsNotes({ ...week, also: [] })).toEqual([])
  })

  it('labels a duo’s overall average apart from its best game', () => {
    expect(duoAllGamesLine({ nameA: 'a', nameB: 'b', games: 7, wins: 3, losses: 4, avgScore: 5.3 }))
      .toBe('**All games** · 5.3 average performance score')
  })
})
