import { describe, expect, it } from 'vitest'
import {
  codeBlock,
  kdaRatio,
  padLeft,
  padRight,
  queueName,
  resultColor,
  scoreBar,
  winRate,
  championKey,
  plain,
} from '../src/discord/render/tokens.ts'

describe('tokens', () => {
  it('names the three tracked queues and falls back for anything else', () => {
    expect(queueName(420)).toBe('Ranked Solo/Duo')
    expect(queueName(440)).toBe('Ranked Flex')
    expect(queueName(710)).toBe('Ranked 5s')
    expect(queueName(1700)).toBe('Queue 1700')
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

  it('draws the score bar in proportion and never past its ends', () => {
    expect(scoreBar(0)).toBe('░░░░░')
    expect(scoreBar(10)).toBe('█████')
    expect(scoreBar(5)).toBe('███░░')
    expect(scoreBar(99)).toBe('█████')
    expect(scoreBar(-4)).toBe('░░░░░')
  })

  it('separates win and loss by colour', () => {
    expect(resultColor(true)).not.toBe(resultColor(false))
  })

  it('has no win rate to report before a game is played', () => {
    expect(winRate(0, 0)).toBe('—')
    expect(winRate(3, 1)).toBe('75%')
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

describe('plain', () => {
  it('strips emoji, which the card font draws as a NO GLYPH box', () => {
    expect(plain('👑 MVP')).toBe('MVP')
    expect(plain('🛡 Frontline')).toBe('Frontline')
    expect(plain('👁 Vision Control')).toBe('Vision Control')
  })

  it('turns an arrow into ASCII rather than dropping it', () => {
    expect(plain('Gold IV → Gold II')).toBe('Gold IV -> Gold II')
  })

  it('leaves the punctuation Inter can actually draw', () => {
    expect(plain('Ranked 5s · 30:44')).toBe('Ranked 5s · 30:44')
    expect(plain('bibi — 6.6 average')).toBe('bibi — 6.6 average')
  })
})
