/**
 * One-off: post a stored squad game's report into a server's report channel.
 * Used to verify the real Discord posting path, and to re-send a report the
 * poller could not deliver — the bot being absent from the server, say.
 *
 * Takes a match id and, when the match is a squad game in more than one server,
 * the guild id to post to. Only reads; records, milestones and session state
 * are untouched, so re-sending cannot double-announce anything.
 */
import { Client, GatewayIntentBits } from 'discord.js'
import { prisma } from '../src/db.ts'
import { logger } from '../src/logger.ts'
import { env } from '../src/env.ts'
import { matchSummary } from '../src/riot/schemas.ts'
import { buildSquadReport } from '../src/matches/processMatch.ts'
import { postEmbed, setPosterClient } from '../src/discord/poster.ts'

const matchId = process.argv[2]
const guildId = process.argv[3]
if (!matchId) throw new Error('usage: npx tsx scripts/testPost.ts <matchId> [guildId]')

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

const guild = await prisma.guild.findUniqueOrThrow({ where: { id: squadGame.guildId } })
if (!guild.reportChannelId) throw new Error('no report channel set for this server')

const row = await prisma.match.findUniqueOrThrow({ where: { matchId } })
const match = matchSummary.parse(row.raw)
// The squad is this server's own members on that team — not every linked player
// in the match, who may belong to a different server.
const members = await prisma.guildMember.findMany({
  where: { guildId: squadGame.guildId },
  select: { puuid: true },
})
const puuids = (
  await prisma.performance.findMany({
    where: {
      matchId,
      teamId: squadGame.teamId,
      puuid: { in: members.map((member) => member.puuid) },
    },
    select: { puuid: true },
  })
).map((performance) => performance.puuid)

const embed = await buildSquadReport(matchId, match, squadGame.teamId, puuids, squadGame.isFullSquad)
if (!embed) throw new Error('could not build a report for that match')

const client = new Client({ intents: [GatewayIntentBits.Guilds] })
await client.login(env.DISCORD_TOKEN)
setPosterClient(client)

const posted = await postEmbed(guild.reportChannelId, embed)
logger.info(
  { matchId, guildId: squadGame.guildId, channelId: guild.reportChannelId, size: puuids.length, posted },
  'test post',
)

await client.destroy()
await prisma.$disconnect()
