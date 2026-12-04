import { describe, expect, it } from 'vitest'
import {
  ACTIVE_POLL_MS,
  ACTIVE_WINDOW_MS,
  IDLE_POLL_MS,
  MinHeap,
  byNextPollAt,
  pollIntervalFor,
  type PollEntry,
} from '../src/poller/minHeap.ts'

const numbers = (): MinHeap<number> => new MinHeap<number>((a, b) => a - b)

describe('MinHeap', () => {
  it('is empty to start with', () => {
    const heap = numbers()
    expect(heap.size).toBe(0)
    expect(heap.peek()).toBeUndefined()
    expect(heap.pop()).toBeUndefined()
  })

  it('pops in sorted order whatever the push order', () => {
    const heap = numbers()
    const input = [42, 7, 19, 3, 88, 3, 0, -5, 1_000, 12]
    for (const value of input) heap.push(value)

    const popped: number[] = []
    for (;;) {
      const next = heap.pop()
      if (next === undefined) break
      popped.push(next)
    }

    expect(popped).toEqual([...input].sort((a, b) => a - b))
    expect(heap.size).toBe(0)
  })

  it('survives interleaved pushes and pops', () => {
    const heap = numbers()
    const reference: number[] = []

    let seed = 12_345
    const random = (): number => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648
      return seed
    }

    for (let step = 0; step < 500; step++) {
      if (reference.length === 0 || random() % 3 !== 0) {
        const value = random() % 10_000
        heap.push(value)
        reference.push(value)
      } else {
        reference.sort((a, b) => a - b)
        expect(heap.pop()).toBe(reference.shift())
      }
      expect(heap.size).toBe(reference.length)
    }
  })

  it('peek always shows the earliest poll without removing it', () => {
    const heap = new MinHeap<PollEntry>(byNextPollAt)
    heap.push({ puuid: 'later', nextPollAt: 5_000 })
    heap.push({ puuid: 'soonest', nextPollAt: 100 })
    heap.push({ puuid: 'middle', nextPollAt: 2_000 })

    expect(heap.peek()?.puuid).toBe('soonest')
    expect(heap.size).toBe(3)
    expect(heap.pop()?.puuid).toBe('soonest')
    expect(heap.peek()?.puuid).toBe('middle')
  })

  it('clears for a rebuild from the database', () => {
    const heap = numbers()
    heap.push(1)
    heap.push(2)
    heap.clear()
    expect(heap.size).toBe(0)
    expect(heap.peek()).toBeUndefined()
  })
})

/**
 * These assert that the window runs from when a game ENDED, not when it began.
 * They are written against a long game on purpose: with a 45-minute game the two
 * readings disagree, and the start-based one drops the player to the slow
 * cadence while they are still most likely to queue again.
 */
describe('pollIntervalFor', () => {
  const now = Date.UTC(2026, 11, 4, 12, 0, 0)
  const minutesAgo = (n: number): Date => new Date(now - n * 60_000)

  it('polls fast for a game that just ended', () => {
    expect(pollIntervalFor(minutesAgo(1), now)).toBe(ACTIVE_POLL_MS)
  })

  it('polls slowly for a player who has never been seen', () => {
    expect(pollIntervalFor(null, now)).toBe(IDLE_POLL_MS)
  })

  it('polls slowly once the window has passed', () => {
    expect(pollIntervalFor(minutesAgo(61), now)).toBe(IDLE_POLL_MS)
  })

  it('keeps a long game active that measuring from its start would not', () => {
    // A 45-minute game that ended 20 minutes ago: it STARTED 65 minutes ago,
    // which is already outside the window. Measured from the end it is active.
    const ended = minutesAgo(20)
    const started = new Date(ended.getTime() - 45 * 60_000)

    expect(now - started.getTime()).toBeGreaterThan(ACTIVE_WINDOW_MS)
    expect(pollIntervalFor(ended, now)).toBe(ACTIVE_POLL_MS)
    expect(pollIntervalFor(started, now)).toBe(IDLE_POLL_MS)
  })

  it('treats the window edge as no longer active', () => {
    expect(pollIntervalFor(new Date(now - ACTIVE_WINDOW_MS), now)).toBe(IDLE_POLL_MS)
    expect(pollIntervalFor(new Date(now - ACTIVE_WINDOW_MS + 1), now)).toBe(ACTIVE_POLL_MS)
  })
})
