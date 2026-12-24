import { describe, expect, it } from 'vitest'
import {
  championName,
  codeBlock,
  kdaRatio,
  list,
  ordinal,
  padLeft,
  padRight,
  proudScore,
  queueName,
  resultColor,
  winRate,
  championKey,
} from '../src/discord/render/tokens.ts'

describe('tokens', () => {
  it('names every mode, and never shows a number for one it does not know', () => {
    expect(queueName(420)).toBe('Ranked Solo/Duo')
    expect(queueName(710)).toBe('Ranked 5s')
    expect(queueName(1700)).toBe('Arena')
    expect(queueName(2400)).toBe('ARAM: Mayhem')
    expect(queueName(99_999)).toBe('Special mode')
  })

  it('keeps a low score to itself', () => {
    expect(proudScore(7.26)).toBe('7.3')
    expect(proudScore(5)).toBe('5.0')
    expect(proudScore(4.99)).toBeNull()
  })

  it('writes places and lists the way people do', () => {
    expect([1, 2, 3, 4, 11, 22].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '22nd'])
    expect([list([]), list(['a']), list(['a', 'b']), list(['a', 'b', 'c'])]).toEqual(['', 'a', 'a and b', 'a, b and c'])
  })

  it('calls a deathless game Perfect rather than dividing by zero', () => {
    expect(kdaRatio(7, 0, 3)).toBe('Perfect')
    expect(kdaRatio(3, 2, 8)).toBe('5.50')
  })

  it('pads both ways so a code block lines up', () => {
    expect(padRight('bibi', 8)).toBe('bibi    ')
    expect(padLeft('7.5', 6)).toBe('   7.5')
    // Over-long values are cut, never allowed to shunt the next column along.
    expect(padRight('averyverylongname', 6)).toHaveLength(6)
  })

  it('fences a table so Discord keeps the spacing', () => {
    expect(codeBlock(['a', 'b'])).toBe('```\na\nb\n```')
  })

  it('separates win and loss by colour', () => {
    expect(resultColor(true)).not.toBe(resultColor(false))
  })

  it('has no win rate to report before a game is played', () => {
    expect(winRate(0, 0)).toBe('—')
    expect(winRate(3, 1)).toBe('75%')
  })
})

describe('champion names', () => {
  it('are written the way the game writes them', () => {
    const written: Record<string, string> = {
      LeeSin: 'Lee Sin', MissFortune: 'Miss Fortune', TahmKench: 'Tahm Kench', Kaisa: 'Kai’Sa', Belveth: 'Bel’Veth',
      DrMundo: 'Dr. Mundo', JarvanIV: 'Jarvan IV', MonkeyKing: 'Wukong', Leblanc: 'LeBlanc', KSante: 'K’Sante',
      Nunu: 'Nunu & Willump', Renata: 'Renata Glasc', Ahri: 'Ahri',
    }
    for (const [key, name] of Object.entries(written)) expect(championName(key)).toBe(name)
  })
})

describe('champion keys', () => {
  it('passes a champion through untouched', () => {
    // Riot's championName is the Data Dragon key for all but a handful, so a
    // champion released tomorrow needs no code change.
    expect(championKey('Aphelios')).toBe('Aphelios')
    expect(championKey('KSante')).toBe('KSante')
  })

  it('fixes the keys Riot spells differently', () => {
    expect(championKey('FiddleSticks')).toBe('Fiddlesticks')
    expect(championKey('Wukong')).toBe('MonkeyKing')
  })
})
