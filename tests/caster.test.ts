import { describe, expect, it } from 'vitest'
import { LINES, casterLine, fill, pick, type LineEvent } from '../src/discord/caster/lines.ts'

const EVENTS = Object.keys(LINES) as LineEvent[]

describe('caster lines', () => {
  it('has several alternatives for every event so posts do not repeat', () => {
    for (const event of EVENTS) {
      expect(LINES[event].length, event).toBeGreaterThanOrEqual(3)
    }
  })

  it('only uses placeholders the report actually supplies', () => {
    const allowed = new Set([
      'name',
      'champ',
      'kda',
      'score',
      'duo',
      'record',
      'lineup',
      'kills',
      'rank',
      'queue',
      'value',
      'label',
    ])
    for (const event of EVENTS) {
      for (const line of LINES[event]) {
        for (const match of line.matchAll(/\{(\w+)\}/g)) {
          expect(allowed.has(match[1] ?? ''), `${event}: ${line}`).toBe(true)
        }
      }
    }
  })

  it('never leaves a placeholder unfilled in a real call', () => {
    for (let attempt = 0; attempt < 50; attempt++) {
      const line = casterLine('MVP', {
        name: 'fumu',
        champ: 'Rengar',
        kda: '13/6/16',
        score: '7.4',
      })
      expect(line).not.toMatch(/\{\w+\}/)
    }
  })

  it('leaves unknown placeholders alone rather than printing undefined', () => {
    expect(fill('hi {name}, {mystery}', { name: 'x' })).toBe('hi x, {mystery}')
  })

  it('picks from the list and rejects an empty one', () => {
    expect(['a', 'b']).toContain(pick(['a', 'b']))
    expect(() => pick([])).toThrow()
  })

  it('keeps losing lines encouraging, never mocking', () => {
    // Honor, never shame: a loss line must not name a player or a stat to blame.
    for (const line of [...LINES.LOSS, ...LINES.FULL_SQUAD_LOSS]) {
      expect(line).not.toMatch(/\{name\}|\{kda\}|\{score\}/)
    }
  })
})
