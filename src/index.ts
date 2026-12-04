import { logger } from './logger.ts'

async function main(): Promise<void> {
  logger.info('Rift Recap starting')

  // M1: log in the Discord client and register the command handler.
  // M2: rebuild the poll heap from players.next_poll_at and start the scheduler.

  logger.warn('nothing wired up yet — see the build plan in CLAUDE.md')
}

main().catch((error: unknown) => {
  logger.error({ error }, 'fatal error during startup')
  process.exit(1)
})
