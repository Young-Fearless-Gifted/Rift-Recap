import type { RoutingValue } from './routing.ts'

export interface WindowLimit {
  /** How many requests the window allows. */
  readonly requests: number
  /** Window length in milliseconds. */
  readonly windowMs: number
}

/** A Riot personal key allows 20 requests/second and 100 requests/2 minutes. */
export const PERSONAL_KEY_LIMITS: readonly WindowLimit[] = [
  { requests: 20, windowMs: 1_000 },
  { requests: 100, windowMs: 120_000 },
]

interface Bucket {
  readonly limit: WindowLimit
  /** Timestamps of granted requests inside this window, oldest first. */
  readonly stamps: number[]
}

export type Clock = () => number
export type Sleeper = (ms: number) => Promise<void>

const realSleep: Sleeper = (ms) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms)
  })

/**
 * Sliding-window limiter, one set of windows per routing value.
 *
 * Hand-written on purpose — do not swap in a rate-limit package.
 *
 * `now` and `sleep` are injectable so tests can drive a fake clock instead of
 * waiting in real time.
 */
export class RateLimiter {
  private readonly buckets = new Map<RoutingValue, Bucket[]>()
  /**
   * One promise chain per routing value. Callers queue behind each other, so two
   * requests can never both see the last free slot and both take it.
   */
  private readonly chains = new Map<RoutingValue, Promise<void>>()
  /** Set by a 429: no request on this routing value until this timestamp. */
  private readonly pausedUntil = new Map<RoutingValue, number>()

  constructor(
    private readonly limits: readonly WindowLimit[] = PERSONAL_KEY_LIMITS,
    private readonly now: Clock = Date.now,
    private readonly sleep: Sleeper = realSleep,
  ) {}

  /** Resolves when the caller may send a request on this routing value. */
  async acquire(routing: RoutingValue): Promise<void> {
    const previous = this.chains.get(routing) ?? Promise.resolve()

    let release = (): void => undefined
    const mine = new Promise<void>((resolve) => {
      release = resolve
    })
    this.chains.set(
      routing,
      previous.then(() => mine),
    )

    await previous
    try {
      await this.waitForSlot(routing)
    } finally {
      release()
    }
  }

  /** Called after a 429: pause this routing value for `Retry-After` seconds. */
  penalize(routing: RoutingValue, retryAfterSeconds: number): void {
    const until = this.now() + Math.max(0, retryAfterSeconds) * 1_000
    this.pausedUntil.set(routing, Math.max(until, this.pausedUntil.get(routing) ?? 0))
  }

  private async waitForSlot(routing: RoutingValue): Promise<void> {
    const buckets = this.bucketsFor(routing)

    for (;;) {
      const now = this.now()

      const paused = this.pausedUntil.get(routing) ?? 0
      if (paused > now) {
        await this.sleep(paused - now)
        continue
      }

      let waitMs = 0
      for (const { limit, stamps } of buckets) {
        while (stamps.length > 0 && now - (stamps[0] ?? 0) >= limit.windowMs) {
          stamps.shift()
        }
        if (stamps.length >= limit.requests) {
          const oldest = stamps[0] ?? now
          waitMs = Math.max(waitMs, limit.windowMs - (now - oldest))
        }
      }

      if (waitMs > 0) {
        await this.sleep(waitMs)
        continue
      }

      for (const { stamps } of buckets) {
        stamps.push(now)
      }
      return
    }
  }

  private bucketsFor(routing: RoutingValue): Bucket[] {
    const existing = this.buckets.get(routing)
    if (existing) return existing

    const created = this.limits.map((limit) => ({ limit, stamps: [] as number[] }))
    this.buckets.set(routing, created)
    return created
  }
}
