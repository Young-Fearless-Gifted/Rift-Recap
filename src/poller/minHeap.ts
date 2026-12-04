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

  push(_item: T): void {
    throw new Error('MinHeap.push not implemented — M2')
  }

  pop(): T | undefined {
    throw new Error('MinHeap.pop not implemented — M2')
  }
}

export interface PollEntry {
  readonly puuid: string
  readonly nextPollAt: number
}

/** Active = a game finished in the last hour. */
export const ACTIVE_POLL_MS = 2 * 60_000
export const IDLE_POLL_MS = 20 * 60_000
export const ACTIVE_WINDOW_MS = 60 * 60_000
