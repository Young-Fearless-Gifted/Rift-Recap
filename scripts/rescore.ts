import { logger } from '../src/logger.ts'

/**
 * Recomputes every performances.score from matches.raw. This is why the raw JSON
 * is stored: a weight change stays a one-script job.
 */
async function main(): Promise<void> {
  logger.warn('rescore not implemented — M3')
}

main().catch((error: unknown) => {
  logger.error({ error }, 'rescore failed')
  process.exit(1)
})
