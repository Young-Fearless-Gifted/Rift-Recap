import { MessageFlags, SlashCommandBuilder } from 'discord.js'
import { prisma } from '../../db.ts'
import { env } from '../../env.ts'
import { donnieCard } from '../../features/donnie.ts'
import { pageOf, withBoardLink } from '../boardLink.ts'
import { replyOptions } from '../poster.ts'
import { championTags } from '../render/championEmoji.ts'
import { renderDonnie } from '../render/index.ts'
import { opggProfileUrl, playerPictureUrl } from '../render/tokens.ts'
import type { Command } from './index.ts'

/**
 * One friend's climb to Gold. Postgres only.
 *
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
          select: { puuid: true },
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
    const { puuid } = membership
    const [card, page] = await Promise.all([donnieCard(guildId, puuid), pageOf(guildId)])
    if (!card) {
      await interaction.editReply('Donnie is no longer linked here.')
      return
    }

    const tags = await championTags(card.games.map((game) => game.champion))
    const reply = await renderDonnie({
      ...card,
      games: card.games.map((game, index) => ({ ...game, championTag: tags[index] ?? game.champion })),
      opggUrl: opggProfileUrl(card.gameName, card.tagLine),
      // The site draws a climb, so there is no picture until there is a rank and a game.
      pictureUrl:
        page && card.road && card.games.length > 0
          ? playerPictureUrl(page.base, page.webToken, 'donnie', puuid)
          : null,
    })
    await interaction.editReply(replyOptions(await withBoardLink(guildId, card, reply)))
  },
}
