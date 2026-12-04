import { describe, expect, it } from 'vitest'
import { PERSONAL_KEY_LIMITS, RateLimiter } from '../src/riot/rateLimiter.ts'
import { FakeClock, maxInAnyWindow } from './fakeClock.ts'

describe('RateLimiter', () => {
  it('never exceeds either window across 150 requests', async () => {
    const clock = new FakeClock()
    const limiter = new RateLimiter(PERSONAL_KEY_LIMITS, clock.now, clock.sleep)

    const grants: number[] = []
    const all = Array.from({ length: 150 }, async () => {
      await limiter.acquire('americas')
      grants.push(clock.now())
    })

    for (let t = 0; t <= 300_000; t += 250) {
      await clock.advanceTo(t)
    }
    await Promise.all(all)

    expect(grants).toHaveLength(150)
    for (const limit of PERSONAL_KEY_LIMITS) {
      expect(maxInAnyWindow(grants, limit.windowMs)).toBeLessThanOrEqual(limit.requests)
    }
  })

  it('keeps a separate budget per routing value', async () => {
    const clock = new FakeClock()
    const limiter = new RateLimiter(PERSONAL_KEY_LIMITS, clock.now, clock.sleep)

    const grants: number[] = []
    const all = [
      ...Array.from({ length: 20 }, async () => {
        await limiter.acquire('americas')
        grants.push(clock.now())
      }),
      ...Array.from({ length: 20 }, async () => {
        await limiter.acquire('na1')
        grants.push(clock.now())
      }),
    ]

    await clock.advanceTo(0)
    await Promise.all(all)

    // 40 requests at t=0 would break a shared 20/second window.
    expect(grants).toHaveLength(40)
    expect(grants.every((at) => at === 0)).toBe(true)
  })

  it('pauses only the penalised routing value after a 429', async () => {
    const clock = new FakeClock()
    const limiter = new RateLimiter(PERSONAL_KEY_LIMITS, clock.now, clock.sleep)

    limiter.penalize('na1', 5)

    let americasAt = -1
    let na1At = -1
    const all = [
      limiter.acquire('americas').then(() => {
        americasAt = clock.now()
      }),
      limiter.acquire('na1').then(() => {
        na1At = clock.now()
      }),
    ]

    for (let t = 0; t <= 6_000; t += 250) {
      await clock.advanceTo(t)
    }
    await Promise.all(all)

    expect(americasAt).toBe(0)
    expect(na1At).toBe(5_000)
  })

  it('serialises callers so the last free slot is taken once', async () => {
    const clock = new FakeClock()
    // One request per second makes any double-grant visible immediately.
    const limiter = new RateLimiter([{ requests: 1, windowMs: 1_000 }], clock.now, clock.sleep)

    const grants: number[] = []
    const all = Array.from({ length: 5 }, async () => {
      await limiter.acquire('americas')
      grants.push(clock.now())
    })

    for (let t = 0; t <= 10_000; t += 250) {
      await clock.advanceTo(t)
    }
    await Promise.all(all)

    expect(grants).toEqual([0, 1_000, 2_000, 3_000, 4_000])
  })
})
