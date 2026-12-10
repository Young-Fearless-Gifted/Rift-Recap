/**
 * The app's own emoji: item, rune and summoner spell icons, uploaded by
 * `npm run emoji:sync`. Application emoji work in every server the bot posts
 * in, which is what lets `/rate` draw a build as icons.
 *
 * Read over REST rather than through the gateway client, so the bot, the
 * preview script and the sync script all see the same list. A failed lookup is
 * an empty map: every caller falls back to names, never to a broken message.
 */
import { REST, Routes } from 'discord.js'
import { z } from 'zod'
import { env } from '../env.ts'
import { logger } from '../logger.ts'

const REFRESH_MS = 60 * 60 * 1_000

export const appEmojiList = z.object({
  items: z.array(z.object({ id: z.string(), name: z.string() })),
})

let cached: ReadonlyMap<string, string> = new Map()
let fetchedAt = 0

/** Emoji name → the `<:name:id>` markdown that draws it. */
export async function appEmojis(): Promise<ReadonlyMap<string, string>> {
  if (Date.now() - fetchedAt < REFRESH_MS) return cached

  try {
    const rest = new REST().setToken(env.DISCORD_TOKEN)
    const list = appEmojiList.parse(await rest.get(Routes.applicationEmojis(env.DISCORD_CLIENT_ID)))
    cached = new Map(list.items.map((emoji) => [emoji.name, `<:${emoji.name}:${emoji.id}>`]))
  } catch (error) {
    logger.warn({ error }, 'app emoji lookup failed; builds fall back to names')
  }
  fetchedAt = Date.now()
  return cached
}
