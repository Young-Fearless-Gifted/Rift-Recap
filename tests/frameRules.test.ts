import { describe, expect, it } from 'vitest'
import { MILESTONE_LADDERS } from '../src/features/alertRules.ts'
import { FRAMES, FRAME_KEYS, frameAt, framesUnlocked } from '../src/features/frameRules.ts'

describe('card frames', () => {
  it('are each unlocked by a rung that exists, one frame to a rung', () => {
    const rungs = FRAME_KEYS.map((key) => `${FRAMES[key].quest} ${FRAMES[key].rung}`)
    expect(new Set(rungs).size).toBe(rungs.length)
    for (const key of FRAME_KEYS) {
      expect(MILESTONE_LADDERS[FRAMES[key].quest] as readonly number[], key).toContain(FRAMES[key].rung)
      expect(frameAt(FRAMES[key].quest, FRAMES[key].rung)).toBe(key)
    }
    expect(frameAt('GAMES_PLAYED', 10)).toBeNull()
  })

  it('count for every rung below the highest one written down', () => {
    // A history read in at once only writes the top rung it reached.
    expect(framesUnlocked([{ key: 'GAMES_PLAYED', detail: '100' }, { key: 'MVP_COUNT', detail: '1' }]))
      .toEqual(['BLUE', 'HOOD', 'CAUTION', 'GREEN'])
  })

  it('are none for someone new, or for the old milestones that are no longer shown', () => {
    expect(framesUnlocked([])).toEqual([])
    expect(framesUnlocked([{ key: 'FIRST_WIN_ON_CHAMPION', detail: 'Ahri' }])).toEqual([])
  })
})
