import { createRequire } from 'node:module'
import pino from 'pino'
import { env } from './env.ts'

/**
 * Pretty logs locally, plain JSON in production.
 *
 * Decided by whether `pino-pretty` is actually installed rather than by
 * NODE_ENV: it is a devDependency, so a production install does not have it,
 * and a missing transport target is a hard crash at startup. Railway does not
 * set NODE_ENV for you, so gating on that variable meant the bot crash-looped
 * on deploy until someone remembered to add it.
 *
 * Structured JSON is what a hosting platform's log viewer wants anyway.
 */
function prettyTransport(): { target: string; options: Record<string, unknown> } | undefined {
  try {
    createRequire(import.meta.url).resolve('pino-pretty')
    return { target: 'pino-pretty', options: { colorize: true } }
  } catch {
    return undefined
  }
}

const transport = prettyTransport()

export const logger = pino({
  level: env.LOG_LEVEL,
  ...(transport ? { transport } : {}),
})
