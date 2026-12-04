import { z } from 'zod'

/**
 * Every environment variable the bot needs, validated once at startup so a
 * missing key fails immediately instead of at the first Riot call.
 */
const schema = z.object({
  RIOT_API_KEY: z.string().min(1),
  DISCORD_TOKEN: z.string().min(1),
  DISCORD_CLIENT_ID: z.string().min(1),
  DATABASE_URL: z.string().min(1),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
})

export type Env = z.infer<typeof schema>

export const env: Env = schema.parse(process.env)
