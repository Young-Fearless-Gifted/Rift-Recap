import { MessageFlags, SlashCommandBuilder } from 'discord.js'
import { prisma } from '../../db.ts'
import { env } from '../../env.ts'
import { currentWinStreak } from '../../features/alertRules.ts'
import { roadToGold } from '../../features/goldRules.ts'
import { TRACKED_QUEUE_IDS } from '../../matches/squad.ts'
import { withBoardLink } from '../boardLink.ts'
import { replyOptions } from '../poster.ts'
import { championTags } from '../render/championEmoji.ts'
import { renderDonnie } from '../render/index.ts'
import type { Command } from './index.ts'

const GAMES_SHOWN = 5

/** Read further back than the card shows, so a long win streak is counted whole. */
const GAMES_READ = 30

/**
 * One friend's climb to Gold. Postgres only.
 *
 * Solo/Duo games only, because those are the ones that move the LP it counts.
 * Who Donnie is comes from the environment: this repo is public and his
 * Discord account is not ours to publish.
 */
export const donnie: Command = {
  data: new SlashCommandBuilder()
    .setName('donnie')
    .setDescription('How far Donnie is from Gold, and his latest ranked games'),

  async execute(interaction) {
    const guildId = interaction.guildId
    if (!guildId) {
      await interaction.reply({
        content: 'Run this in a server, not a DM.',
        flags: MessageFlags.Ephemeral,
      })
      return
    }

    const membership = env.DONNIE_DISCORD_ID
      ? await prisma.guildMember.findUnique({
          where: { guildId_discordUserId: { guildId, discordUserId: env.DONNIE_DISCORD_ID } },
          select: { puuid: true, player: { select: { gameName: true, tagLine: true } } },
        })
      : null
    if (!membership) {
      await interaction.reply({
        content: 'Donnie has not linked an account in this server. He can run `/link` to start.',
        flags: MessageFlags.Ephemeral,
      })
      return
    }

    await interaction.deferReply()
    const { puuid, player } = membership

    const [history, recent] = await Promise.all([
      prisma.rankSnapshot.findMany({
        where: { puuid, queue: 'RANKED_SOLO_5x5' },
        orderBy: { capturedAt: 'asc' },
        select: { tier: true, division: true, lp: true, capturedAt: true },
      }),
      prisma.performance.findMany({
        where: { puuid, match: { queueId: TRACKED_QUEUE_IDS.RANKED_SOLO } },
        orderBy: { match: { startedAt: 'desc' } },
        take: GAMES_READ,
        select: {
          champion: true, win: true, kills: true, deaths: true, assists: true, score: true,
          match: { select: { startedAt: true } },
        },
      }),
    ])
    const games = recent.slice(0, GAMES_SHOWN)
    const tags = await championTags(games.map((game) => game.champion))

    const view = {
      ...player,
      road: roadToGold(history),
      winStreak: currentWinStreak(recent.map((game) => game.win).reverse()),
      games: games.map(({ match, ...game }, index) => ({
        ...game,
        championTag: tags[index] ?? game.champion,
        startedAt: match.startedAt,
      })),
    }

    await interaction.editReply(replyOptions(await withBoardLink(guildId, player, await renderDonnie(view))))
  },
}
