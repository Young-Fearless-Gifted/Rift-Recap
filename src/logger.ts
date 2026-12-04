import pino from 'pino'
import { env } from './env.ts'

const pretty = process.env.NODE_ENV !== 'production'

export const logger = pino({
  level: env.LOG_LEVEL,
  ...(pretty ? { transport: { target: 'pino-pretty', options: { colorize: true } } } : {}),
})
