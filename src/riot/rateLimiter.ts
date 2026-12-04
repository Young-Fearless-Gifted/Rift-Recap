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

/**
 * Sliding-window limiter, one set of windows per routing value.
 *
 * Hand-written on purpose — do not swap in a rate-limit package.
 * `now` is injectable so the tests can drive it with a fake clock.
 */
export class RateLimiter {
  constructor(
    private readonly limits: readonly WindowLimit[] = PERSONAL_KEY_LIMITS,
    private readonly now: () => number = Date.now,
  ) {}

  /** Resolves when the caller may send a request on this routing value. */
  async acquire(_routing: RoutingValue): Promise<void> {
    throw new Error('RateLimiter.acquire not implemented — M2')
  }

  /** Called after a 429: pause this routing value for `Retry-After` seconds. */
  penalize(_routing: RoutingValue, _retryAfterSeconds: number): void {
    throw new Error('RateLimiter.penalize not implemented — M2')
  }
}
