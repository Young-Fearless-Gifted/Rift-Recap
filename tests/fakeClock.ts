/** Lets the queued microtasks and the timers we resolved actually run. */
const flush = (): Promise<void> =>
  new Promise((resolve) => {
    setImmediate(resolve)
  })

/**
 * A controllable clock. Nothing waits in real time: `sleep` parks a resolver
 * until the test advances past its deadline.
 */
export class FakeClock {
  private current = 0
  private timers: { at: number; resolve: () => void }[] = []

  now = (): number => this.current

  sleep = (ms: number): Promise<void> =>
    new Promise((resolve) => {
      this.timers.push({ at: this.current + Math.max(0, ms), resolve })
    })

  /** Move time forward to `target`, firing every timer due along the way. */
  async advanceTo(target: number): Promise<void> {
    for (;;) {
      await flush()
      const due = this.timers
        .filter((timer) => timer.at <= target)
        .sort((a, b) => a.at - b.at)[0]
      if (!due) break

      this.timers.splice(this.timers.indexOf(due), 1)
      this.current = Math.max(this.current, due.at)
      due.resolve()
    }
    this.current = Math.max(this.current, target)
    await flush()
  }
}

/** The most grants that ever fall inside a single window of `windowMs`. */
export function maxInAnyWindow(grants: readonly number[], windowMs: number): number {
  let worst = 0
  for (const start of grants) {
    const inside = grants.filter((at) => at >= start && at < start + windowMs).length
    worst = Math.max(worst, inside)
  }
  return worst
}
