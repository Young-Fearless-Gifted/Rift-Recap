/**
 * Upload item, rune, summoner spell and champion icons as the app's own
 * emoji, so `/rate` can draw a build as icons and `/squad` and `/profile`
 * can show a player's other champions as small icons beside the portrait.
 *
 * ```
 * npm run emoji:sync              # upload what is missing, drop what went stale
 * npm run emoji:sync -- --dry-run # say what would change, change nothing
 * ```
 *
 * Run it after a patch adds or renames items. It only ever touches emoji whose
 * names end in the `_i123` / `_r123` / `_s123` / `_c123` suffix it gives them, so any
 * emoji uploaded by hand are left alone. Talks to Discord over REST: no
 * gateway session, so it is safe to run while the bot is up.
 */
import { REST, Routes } from 'discord.js'
import { env } from '../src/env.ts'
import { logger } from '../src/logger.ts'
import { appEmojiList } from '../src/discord/emoji.ts'
import { gameData, type BuildPiece } from '../src/discord/render/gameData.ts'

/** Discord's limit for one emoji image. */
const MAX_BYTES = 256 * 1024
const OURS = /_[irsc]\d+$/

const dryRun = process.argv.includes('--dry-run')
const rest = new REST().setToken(env.DISCORD_TOKEN)
const route = Routes.applicationEmojis(env.DISCORD_CLIENT_ID)

const data = await gameData()
const wanted = new Map<string, BuildPiece>()
for (const piece of [
  ...data.items.values(), ...data.spells.values(), ...data.runes.values(), ...data.champions.values(),
]) {
  if (piece.uploadable) wanted.set(piece.emojiName, piece)
}

const existing = appEmojiList.parse(await rest.get(route)).items
const have = new Set(existing.map((emoji) => emoji.name))
const stale = existing.filter((emoji) => OURS.test(emoji.name) && !wanted.has(emoji.name))
const missing = [...wanted.values()].filter((piece) => !have.has(piece.emojiName))

logger.info(
  { version: data.version, wanted: wanted.size, existing: existing.length, stale: stale.length, missing: missing.length },
  dryRun ? 'emoji sync (dry run)' : 'emoji sync',
)
if (dryRun) process.exit(0)

for (const emoji of stale) {
  await rest.delete(Routes.applicationEmoji(env.DISCORD_CLIENT_ID, emoji.id))
  logger.info({ name: emoji.name }, 'removed stale emoji')
}

let uploaded = 0
for (const piece of missing) {
  try {
    const response = await fetch(piece.iconUrl)
    if (!response.ok) throw new Error(`icon responded ${response.status}`)
    const bytes = Buffer.from(await response.arrayBuffer())
    if (bytes.length > MAX_BYTES) throw new Error(`icon is ${bytes.length} bytes`)

    await rest.post(route, {
      body: { name: piece.emojiName, image: `data:image/png;base64,${bytes.toString('base64')}` },
    })
    uploaded += 1
    if (uploaded % 25 === 0) logger.info({ uploaded, of: missing.length }, 'uploading')
  } catch (error) {
    // Some keystone icons are over Discord's 256 KB cap; shrink those by hand
    // and upload them under the same name, and the next sync leaves them be.
    const reason = error instanceof Error ? error.message : String(error)
    logger.warn({ reason, name: piece.emojiName, icon: piece.iconUrl }, 'emoji not uploaded; that piece shows as a name')
  }
}

logger.info({ uploaded, failed: missing.length - uploaded }, 'emoji sync done')
