import { describe, expect, it } from 'vitest'
import { highlightAlert, momentAlert } from '../src/discord/embeds.ts'
import {
  MOMENTS, MOMENT_KEYS, QUOTE_LIMIT, cleanQuote, inkOn, isBetterMoment, isGold, momentLine, momentOf, type MomentGame,
} from '../src/features/momentRules.ts'

const game = (overrides: Partial<MomentGame> = {}): MomentGame => ({
  win: true, kills: 5, deaths: 4, assists: 6, score: 5, pentaKills: 0, quadraKills: 0, soloKills: 0,
  objectivesStolen: 0, closeCalls: 0, alliesSaved: 0, outnumberedKills: 0, enemyJungle: 0, dragons: 0, healing: 0,
  mitigated: 0, vision: 20, comeback: null, record: null, rift: true, ...overrides,
})
const kindOf = (overrides: Partial<MomentGame>) => momentOf(game(overrides))?.kind ?? null

describe('what earns a card', () => {
  it('is nothing for an ordinary game', () => {
    expect(momentOf(game())).toBeNull()
  })

  it('has a rule for every kind, at the number it promises', () => {
    expect(kindOf({ pentaKills: 1, quadraKills: 1 })).toBe('PENTAKILL')
    expect(kindOf({ record: { key: 'MOST_KILLS', value: 19 } })).toBe('HISTORY')
    expect(kindOf({ quadraKills: 1 })).toBe('FOUR_DOWN')
    expect(kindOf({ objectivesStolen: 1 })).toBe('THIEF')
    expect(kindOf({ closeCalls: 1 })).toBe('STILL_BREATHING')
    expect([kindOf({ enemyJungle: 19 }), kindOf({ enemyJungle: 20 })]).toEqual([null, 'INVADER'])
    expect([kindOf({ alliesSaved: 4 }), kindOf({ alliesSaved: 5 })]).toEqual([null, 'GUARDIAN'])
    expect([kindOf({ outnumberedKills: 4 }), kindOf({ outnumberedKills: 5 })]).toEqual([null, 'OUTNUMBERED'])
    expect([kindOf({ mitigated: 79_999 }), kindOf({ mitigated: 80_000 })]).toEqual([null, 'THE_WALL'])
    expect([kindOf({ healing: 19_999 }), kindOf({ healing: 20_000 })]).toEqual([null, 'LIFELINE'])
    expect([kindOf({ dragons: 4 }), kindOf({ dragons: 5 })]).toEqual([null, 'DRAGON_SLAYER'])
    expect([kindOf({ vision: 119 }), kindOf({ vision: 120 })]).toEqual([null, 'NIGHT_LIGHT'])
    expect(kindOf({ deaths: 0 })).toBe('UNTOUCHABLE')
    expect([kindOf({ soloKills: 4 }), kindOf({ soloKills: 5 })]).toEqual([null, 'LEAVE_ME_ALONE'])
    expect([kindOf({ kills: 14 }), kindOf({ kills: 15 })]).toEqual([null, 'MENACE'])
    expect([kindOf({ assists: 24 }), kindOf({ assists: 25 })]).toEqual([null, 'EVERYWHERE'])
    expect([kindOf({ score: 6.9 }), kindOf({ score: 7 })]).toEqual([null, 'LOCKED_IN'])
  })

  it('takes the best thing in the game for its name', () => {
    expect(kindOf({ kills: 17, quadraKills: 1, score: 8, record: { key: 'BEST_CS_PER_MIN', value: 9.3 } })).toBe('HISTORY')
  })

  it('renames a card only for a record or a pentakill, because someone may be wearing the old name', () => {
    expect(isBetterMoment('HISTORY', 'MENACE')).toBe(true)
    expect(isBetterMoment('PENTAKILL', 'HISTORY')).toBe(true)
    expect(isBetterMoment('MENACE', 'MENACE')).toBe(false)
    expect(isBetterMoment('STILL_BREATHING', 'MENACE')).toBe(false)
  })

  it('takes a win from a long way down for a comeback', () => {
    const comeback = (kills: number, gold: number, win = true) => momentOf(game({ comeback: { kills, gold }, win }))
    expect(comeback(9, 5_999)).toBeNull()
    expect(momentLine(comeback(10, 0)!)).toBe('Won from 10 kills down')
    expect(momentLine(comeback(4, 6_300)!)).toBe('Won from 6k gold down')
    expect(comeback(16, 11_000, false)).toBeNull()
  })

  it('gives only a pentakill where kills come cheap', () => {
    expect(kindOf({ rift: false, kills: 30, quadraKills: 2, assists: 40, score: 9 })).toBeNull()
    expect(kindOf({ rift: false, pentaKills: 1 })).toBe('PENTAKILL')
  })

  it('does not call it untouchable after a loss, or for barely being there', () => {
    expect(kindOf({ deaths: 0, win: false })).toBeNull()
    expect(kindOf({ deaths: 0, kills: 0, assists: 1 })).toBeNull()
  })

  it('can come from a loss, and never says so', () => {
    const hit = momentOf(game({ win: false, kills: 19 }))!
    expect(hit.kind).toBe('MENACE')
    const view = {
      gameName: 'Someone', champion: 'Kaisa', line: momentLine(hit), number: 3, times: 2, kills: 19, deaths: 10,
      assists: 12, queueId: 420, pictureUrl: null, kind: hit.kind,
    }
    const words = JSON.stringify(highlightAlert(momentAlert(view)).toJSON())
    expect(words).toContain('19 kills')
    expect(words).toContain('their 2nd Menace')
    expect(words).not.toMatch(/loss|lost|defeat/i)
  })

  it('says what was done, in words that fit the number', () => {
    expect(momentLine({ kind: 'THIEF', value: 1, record: null })).toBe('1 objective stolen')
    expect(momentLine({ kind: 'THIEF', value: 2, record: null })).toBe('2 objectives stolen')
    expect(momentLine({ kind: 'HISTORY', value: 19, record: 'MOST_KILLS' })).toBe('Record: 19 kills')
    expect(momentLine({ kind: 'HISTORY', value: 9.397, record: 'BEST_CS_PER_MIN' })).toBe('Record: 9.4 CS a minute')
    for (const kind of MOMENT_KEYS) expect(MOMENTS[kind].how).toBeTruthy()
  })
})

describe('how a card is printed', () => {
  it('is gold for a pentakill, and for a record nobody has beaten yet', () => {
    expect(isGold('PENTAKILL', false)).toBe(true)
    expect([isGold('HISTORY', true), isGold('HISTORY', false)]).toEqual([true, false])
    expect(isGold('THIEF', true)).toBe(false)
  })

  it('has a colour of its own for every kind, with writing that can be read on it', () => {
    expect(new Set(MOMENT_KEYS.map((kind) => MOMENTS[kind].color)).size).toBe(MOMENT_KEYS.length)
    expect([inkOn('#fff200'), inkOn('#880015'), inkOn('#ffffff')]).toEqual(['#0b0b0d', '#ffffff', '#0b0b0d'])
  })
})

describe('a quote', () => {
  it('is kept as written, misspellings and all', () => {
    expect(cleanQuote('  ego. aura.   domian ')).toEqual({ quote: 'ego. aura. domian' })
    expect(cleanQuote('“flow.”')).toEqual({ quote: 'flow.' })
  })

  it('comes off when it is empty', () => {
    expect(cleanQuote('   ')).toEqual({ quote: null })
  })

  it('cannot be long, a link or a ping', () => {
    expect(cleanQuote('a'.repeat(QUOTE_LIMIT))).toHaveProperty('quote')
    for (const bad of ['a'.repeat(QUOTE_LIMIT + 1), 'see https://x.co', 'discord.gg/abc', '@everyone gg', '<@123>']) {
      expect(cleanQuote(bad), bad).toHaveProperty('problem')
    }
  })
})
