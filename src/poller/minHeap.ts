/**
 * Binary min-heap, hand-written on purpose — do not swap in a priority-queue package.
 * The poller keeps one entry per linked player, ordered by nextPollAt.
 */
export class MinHeap<T> {
  private readonly items: T[] = []

  constructor(private readonly compare: (a: T, b: T) => number) {}

  get size(): number {
    return this.items.length
  }

  peek(): T | undefined {
    return this.items[0]
  }

  push(item: T): void {
    this.items.push(item)
    this.siftUp(this.items.length - 1)
  }

  pop(): T | undefined {
    const top = this.items[0]
    if (top === undefined) return undefined

    const last = this.items.pop()
    if (last !== undefined && this.items.length > 0) {
      this.items[0] = last
      this.siftDown(0)
    }
    return top
  }

  /** Drop every entry, for a full rebuild from the database. */
  clear(): void {
    this.items.length = 0
  }

  private siftUp(start: number): void {
    let index = start
    while (index > 0) {
      const parent = (index - 1) >> 1
      if (this.compareAt(index, parent) >= 0) break
      this.swap(index, parent)
      index = parent
    }
  }

  private siftDown(start: number): void {
    let index = start
    for (;;) {
      const left = index * 2 + 1
      const right = left + 1
      let smallest = index

      if (left < this.items.length && this.compareAt(left, smallest) < 0) smallest = left
      if (right < this.items.length && this.compareAt(right, smallest) < 0) smallest = right
      if (smallest === index) break

      this.swap(index, smallest)
      index = smallest
    }
  }

  private compareAt(a: number, b: number): number {
    const left = this.items[a]
    const right = this.items[b]
    if (left === undefined || right === undefined) return 0
    return this.compare(left, right)
  }

  private swap(a: number, b: number): void {
    const left = this.items[a]
    const right = this.items[b]
    if (left === undefined || right === undefined) return
    this.items[a] = right
    this.items[b] = left
  }
}

export interface PollEntry {
  readonly puuid: string
  /** Epoch milliseconds. */
  readonly nextPollAt: number
}

export const byNextPollAt = (a: PollEntry, b: PollEntry): number => a.nextPollAt - b.nextPollAt

/** Active = a game finished in the last hour. */
export const ACTIVE_POLL_MS = 2 * 60_000
/**
 * How long the first game of a night can go unnoticed. It was 20 minutes, and
 * one in ten of them took nearly that long. A check with nothing new is one
 * request, so eight idle players cost under two of the key's fifty a minute.
 */
export const IDLE_POLL_MS = 5 * 60_000
export const ACTIVE_WINDOW_MS = 60 * 60_000

/**
 * How long until this player should be polled again.
 *
 * The window runs from when the last game *ended*, not when it began. Measured
 * from the start, a 45-minute game would leave a player "active" for only the
 * 15 minutes after they actually stopped playing — exactly when they are most
 * likely to queue again — and the next game would then wait for an idle check
 * instead of an active one.
 */
export function pollIntervalFor(lastMatchEndedAt: Date | null, now: number): number {
  if (!lastMatchEndedAt) return IDLE_POLL_MS
  return now - lastMatchEndedAt.getTime() < ACTIVE_WINDOW_MS ? ACTIVE_POLL_MS : IDLE_POLL_MS
}
