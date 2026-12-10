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
  /**
   * How the auto-posted squad report and session recap are drawn.
   *
   * `container` is the default: Discord's Components V2, which is the only
   * layout that puts a champion portrait beside each player without rendering
   * anything. `embed` is the classic surface, kept as a fallback. `image`
   * renders a PNG — the best-looking and the slowest.
   */
  REPORT_STYLE: z.enum(['embed', 'container', 'image']).default('container'),
})

export type Env = z.infer<typeof schema>

export const env: Env = schema.parse(process.env)
