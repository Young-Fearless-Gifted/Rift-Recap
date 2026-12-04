import { Events, type Client } from 'discord.js'
import { logger } from '../logger.ts'

/**
 * Discord rejects an interaction reply more than 3 seconds after the user ran the
 * command, with error 10062. Our handlers defer before touching Postgres, so a
 * 10062 means the event reached us late, not that a handler was slow.
 *
 * Two things can do that: the event loop stalling, or the gateway dropping and
 * Discord replaying the buffered interactions on resume. These logs tell the two
 * apart instead of leaving it to guesswork.
 */

/**
 * Discord's deadline is 3 seconds; stop short of it so a reply that is already
 * in flight is not racing the cutoff.
 */
export const INTERACTION_BUDGET_MS = 2_500

/** How far behind a timer has to fall before the loop counts as stalled. */
const LAG_THRESHOLD_MS = 1_000

const LAG_SAMPLE_MS = 500

/**
 * Sample how late a fixed-interval timer fires. A timer cannot run while the loop
 * is busy, so persistent drift is synchronous work blocking everything — including
 * incoming interactions.
 */
export function watchEventLoopLag(): NodeJS.Timeout {
  let expected = Date.now() + LAG_SAMPLE_MS

  const timer = setInterval(() => {
    const now = Date.now()
    const lag = now - expected
    expected = now + LAG_SAMPLE_MS

    if (lag >= LAG_THRESHOLD_MS) {
      logger.warn({ lagMs: lag }, 'event loop stalled')
    }
  }, LAG_SAMPLE_MS)

  // Never hold the process open just to take samples.
  timer.unref()
  return timer
}

/** Log gateway drops, so a replayed-interaction burst has a visible cause. */
export function logGatewayHealth(client: Client): void {
  client.on(Events.ShardDisconnect, (event, shardId) => {
    logger.warn({ shardId, code: event.code }, 'gateway disconnected')
  })

  client.on(Events.ShardReconnecting, (shardId) => {
    logger.warn({ shardId }, 'gateway reconnecting')
  })

  client.on(Events.ShardResume, (shardId, replayedEvents) => {
    logger.warn({ shardId, replayedEvents }, 'gateway resumed')
  })

  client.on(Events.Error, (error) => {
    logger.error({ error }, 'discord client error')
  })
}
