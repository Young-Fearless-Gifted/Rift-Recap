import { describe, expect, it } from 'vitest'
import { parseRiotId } from '../src/riot/riotId.ts'

describe('parseRiotId', () => {
  it('splits a plain Riot ID', () => {
    expect(parseRiotId('fumu#aeri')).toEqual({ gameName: 'fumu', tagLine: 'aeri' })
  })

  it('keeps spaces in the game name', () => {
    expect(parseRiotId('Hide on bush#KR1')).toEqual({ gameName: 'Hide on bush', tagLine: 'KR1' })
  })

  it('trims surrounding whitespace', () => {
    expect(parseRiotId('  fumu#aeri  ')).toEqual({ gameName: 'fumu', tagLine: 'aeri' })
  })

  it.each(['fumu', '#aeri', 'fumu#', '', '   '])('rejects %o', (input) => {
    expect(() => parseRiotId(input)).toThrow(/Riot ID/)
  })
})
