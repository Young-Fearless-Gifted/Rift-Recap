import { prisma } from '../db.ts'
import { logger } from '../logger.ts'
import { pollPlayer } from '../matches/ingest.ts'
import { closeIdleSessions } from '../sessions/sessions.ts'
import { postWeeklyAwards, postYearWraps } from '../features/weeklyPosts.ts'
import { IDLE_POLL_MS, MinHeap, byNextPollAt, type PollEntry } from './minHeap.ts'

/** Never sleep longer than this, so a reload or /live is noticed promptly. */
const MAX_SLEEP_MS = 60_000

/**
 * Picks who to check next: peek the heap, poll if due, push back with a new
 * nextPollAt, otherwise sleep until the top entry is due. Rebuilt from
 * players.next_poll_at on startup.
 */
export class Scheduler {
  private readonly heap = new MinHeap<PollEntry>(byNextPollAt)
  private running = false
  private wake: (() => void) | undefined

  async start(): Promise<void> {
    if (this.running) return
    this.running = true
    await this.reload()
    logger.info({ players: this.heap.size }, 'poller started')
    void this.loop()
  }

  stop(): void {
    this.running = false
    this.wake?.()
  }

  /** `/live` forces every linked player in a guild back to Active polling. */
  async markGuildActive(guildId: string): Promise<number> {
    const members = await prisma.guildMember.findMany({
      where: { guildId },
      select: { puuid: true },
    })
    if (members.length === 0) return 0

    await prisma.player.updateMany({
      where: { puuid: { in: members.map((member) => member.puuid) } },
      data: { nextPollAt: new Date() },
    })
    await this.reload()
    return members.length
  }

  /**
   * Pick up players linked since the heap was built. Without this a /link lands
   * in the database but stays invisible to the poller until the next restart.
   */
  async refresh(): Promise<void> {
    if (!this.running) return
    await this.reload()
  }

  /** Rebuild the heap from the database — the single source of poll order. */
  private async reload(): Promise<void> {
    // `/unlink` keeps the player row for their history, so opting out has to be
    // read from the memberships or the poller would go on tracking them.
    const players = await prisma.player.findMany({
      where: { memberships: { some: {} } },
      select: { puuid: true, nextPollAt: true },
    })

    this.heap.clear()
    for (const player of players) {
      this.heap.push({ puuid: player.puuid, nextPollAt: player.nextPollAt.getTime() })
    }
    this.wake?.()
  }

  /**
   * Time-based work that is not tied to any one player: closing sessions that
   * have gone quiet, the Sunday awards, and the year in review.
   *
   * Runs on every tick. A failure here must never stop the poll loop, or the
   * jobs after it, so it is logged and swallowed.
   */
  private async runMaintenance(): Promise<void> {
    for (const [name, job] of [
      ['closing idle sessions', closeIdleSessions],
      ['weekly awards', postWeeklyAwards],
      ['year in review', postYearWraps],
    ] as const) {
      try {
        await job()
      } catch (error) {
        logger.error({ error }, `${name} failed`)
      }
    }
  }

  private async loop(): Promise<void> {
    while (this.running) {
      await this.runMaintenance()

      const next = this.heap.peek()

      if (!next) {
        await this.pause(IDLE_POLL_MS)
        continue
      }

      const delay = next.nextPollAt - Date.now()
      if (delay > 0) {
        await this.pause(delay)
        continue
      }

      const entry = this.heap.pop()
      if (!entry) continue

      try {
        const result = await pollPlayer(entry.puuid)

        if (result.newMatchIds.length > 0) {
          logger.info(
            { puuid: entry.puuid, matches: result.newMatchIds.length },
            'stored new matches',
          )
          // New games flip other players Active too, so rebuild rather than
          // pushing this one entry back with a stale view of everyone else.
          await this.reload()
          continue
        }

        this.heap.push({ puuid: entry.puuid, nextPollAt: result.nextPollAt.getTime() })
      } catch (error) {
        logger.error({ error, puuid: entry.puuid }, 'poll failed')
        // Back this player off so one bad account cannot spin the loop.
        this.heap.push({ puuid: entry.puuid, nextPollAt: Date.now() + IDLE_POLL_MS })
      }
    }

    logger.info('poller stopped')
  }

  /** Sleep, but wake early when the heap is rebuilt or the poller stops. */
  private pause(ms: number): Promise<void> {
    return new Promise((resolve) => {
      let timer: NodeJS.Timeout | undefined
      const finish = (): void => {
        clearTimeout(timer)
        this.wake = undefined
        resolve()
      }
      timer = setTimeout(finish, Math.max(0, Math.min(ms, MAX_SLEEP_MS)))
      this.wake = finish
    })
  }
}

export const scheduler = new Scheduler()
