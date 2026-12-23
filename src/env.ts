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
   * How the auto-posted squad report, session recap and weekly awards are drawn.
   *
   * `container` is the default: Discord's Components V2, which is the only
   * layout that puts a champion portrait beside each player without rendering
   * anything. `embed` is the classic surface, kept as a fallback. Nothing is
   * ever posted as a rendered picture.
   */
  REPORT_STYLE: z.enum(['embed', 'container']).default('container'),
  /** Where the web page in `web/` is hosted. Unset turns `/webpage` off. */
  WEB_BASE_URL: z.preprocess((value) => value || undefined, z.url().optional()),
  /** The Discord user `/donnie` is about. Unset, and the command has nobody to show. */
  DONNIE_DISCORD_ID: z.preprocess((value) => value || undefined, z.string().regex(/^\d{17,20}$/).optional()),
})

export type Env = z.infer<typeof schema>

export const env: Env = schema.parse(process.env)
