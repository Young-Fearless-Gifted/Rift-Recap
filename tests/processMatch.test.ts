import { describe, expect, it } from 'vitest'
import {
  FULL_SQUAD_SIZE,
  MIN_SQUAD_SIZE,
  POST_FRESHNESS_MS,
  TRACKED_QUEUE_IDS,
  isFreshEnoughToPost,
} from '../src/matches/squad.ts'

describe('post freshness guard', () => {
  const now = 1_800_000_000_000

  it('posts a game that just finished', () => {
    expect(isFreshEnoughToPost(new Date(now - 60_000), now)).toBe(true)
  })

  it('posts a game from earlier in the session', () => {
    expect(isFreshEnoughToPost(new Date(now - 2 * 60 * 60_000), now)).toBe(true)
  })

  it('stays silent about yesterday, so a backfill cannot spam the channel', () => {
    expect(isFreshEnoughToPost(new Date(now - 24 * 60 * 60_000), now)).toBe(false)
  })

  it('cuts off exactly at the freshness window', () => {
    expect(isFreshEnoughToPost(new Date(now - POST_FRESHNESS_MS), now)).toBe(false)
    expect(isFreshEnoughToPost(new Date(now - POST_FRESHNESS_MS + 1), now)).toBe(true)
  })
})

describe('squad thresholds', () => {
  it('needs two linked players on a team', () => {
    expect(MIN_SQUAD_SIZE).toBe(2)
  })

  it('calls five a full squad', () => {
    expect(FULL_SQUAD_SIZE).toBe(5)
  })

  it('tracks only ranked League queues', () => {
    expect(Object.values(TRACKED_QUEUE_IDS)).toEqual([420, 440, 710])
  })
})
