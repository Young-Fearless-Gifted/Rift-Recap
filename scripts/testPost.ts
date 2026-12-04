/**
 * One-off: post a stored squad game's report into the server's report channel.
 * Used to verify the real Discord posting path. Takes a match id.
 */
import { Client, GatewayIntentBits } from 'discord.js'
import { prisma } from '../src/db.ts'
import { logger } from '../src/logger.ts'
import { env } from '../src/env.ts'
import { matchSummary } from '../src/riot/schemas.ts'
import { buildSquadReport } from '../src/matches/processMatch.ts'
import { postEmbed, setPosterClient } from '../src/discord/poster.ts'

const matchId = process.argv[2]
if (!matchId) throw new Error('usage: npx tsx scripts/testPost.ts <matchId>')

const squadGame = await prisma.squadGame.findFirstOrThrow({ where: { matchId } })
const guild = await prisma.guild.findUniqueOrThrow({ where: { id: squadGame.guildId } })
if (!guild.reportChannelId) throw new Error('no report channel set for this server')

const row = await prisma.match.findUniqueOrThrow({ where: { matchId } })
const match = matchSummary.parse(row.raw)
const puuids = (
  await prisma.performance.findMany({ where: { matchId }, select: { puuid: true } })
).map((performance) => performance.puuid)

const embed = await buildSquadReport(matchId, match, squadGame.teamId, puuids, squadGame.isFullSquad)
if (!embed) throw new Error('could not build a report for that match')

const client = new Client({ intents: [GatewayIntentBits.Guilds] })
await client.login(env.DISCORD_TOKEN)
setPosterClient(client)

const posted = await postEmbed(guild.reportChannelId, embed)
logger.info({ matchId, channelId: guild.reportChannelId, posted }, 'test post')

await client.destroy()
await prisma.$disconnect()
