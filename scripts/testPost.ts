/**
 * One-off: post a stored squad game's report into a server's report channel.
 * Used to verify the real Discord posting path, and to re-send a report the
 * poller could not deliver — the bot being absent from the server, say.
 *
 * Takes a match id and, when the match is a squad game in more than one server,
 * the guild id to post to. Records, milestones and sessions are untouched, so
 * re-sending cannot double-announce anything. The night's recap links to the
 * new report from then on.
 */
import { prisma } from '../src/db.ts'
import { createDiscordClient } from '../src/discord/client.ts'
import { setPosterClient } from '../src/discord/poster.ts'
import { env } from '../src/env.ts'
import { logger } from '../src/logger.ts'
import { postReport } from '../src/matches/processMatch.ts'

const [matchId, guildId] = process.argv.slice(2)
if (!matchId) throw new Error('usage: npx tsx --env-file=.env scripts/testPost.ts <matchId> [guildId]')

const squadGames = await prisma.squadGame.findMany({ where: { matchId } })
if (squadGames.length === 0) throw new Error(`${matchId} is not a squad game in any server`)

// Each server has its own squad for the same match, so with more than one the
// guild has to be named rather than guessed.
const squadGame = guildId
  ? squadGames.find((game) => game.guildId === guildId)
  : squadGames.length === 1
    ? squadGames[0]
    : undefined

if (!squadGame) {
  throw new Error(
    guildId
      ? `${matchId} is not a squad game in ${guildId}`
      : `${matchId} is a squad game in ${squadGames.length} servers; pass one of ` +
        squadGames.map((game) => game.guildId).join(', '),
  )
}

const client = createDiscordClient()
await client.login(env.DISCORD_TOKEN)
setPosterClient(client)

const messageId = await postReport(squadGame.guildId, matchId)
logger.info({ matchId, guildId: squadGame.guildId, posted: messageId !== null }, 'test post')

await client.destroy()
await prisma.$disconnect()
