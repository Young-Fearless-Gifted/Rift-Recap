/**
 * Picks who to check next: peek the heap, poll if due, push back with a new
 * nextPollAt, otherwise sleep until the top entry is due. Rebuilt from
 * players.next_poll_at on startup. Also runs the Sunday awards job.
 */
export class Scheduler {
  async start(): Promise<void> {
    throw new Error('Scheduler.start not implemented — M2')
  }

  stop(): void {
    throw new Error('Scheduler.stop not implemented — M2')
  }

  /** `/live` forces every linked player in a guild back to Active polling. */
  async markGuildActive(_guildId: string): Promise<void> {
    throw new Error('Scheduler.markGuildActive not implemented — M2')
  }
}
