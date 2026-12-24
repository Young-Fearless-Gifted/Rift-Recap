import { MessageFlags, SlashCommandBuilder } from 'discord.js'
import { prisma } from '../../db.ts'
import { env } from '../../env.ts'
import { roadCard } from '../../features/road.ts'
import { pageOf, withBoardLink } from '../boardLink.ts'
import { replyOptions } from '../poster.ts'
import { renderRoad, withPicture } from '../render/index.ts'
import { roadPicture } from '../render/pictures.ts'
import { roadViewOf } from './road.ts'
import type { Command } from './index.ts'

/**
 * One friend's climb to Gold, in his own words. Postgres only. Everyone else
 * has `/road`.
 *
 * Who Donnie is comes from the environment: this repo is public and his
 * Discord account is not ours to publish.
 */
export const donnie: Command = {
  data: new SlashCommandBuilder()
    .setName('donnie')
    .setDescription('Donnie’s road to Gold, and his latest ranked games'),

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
    const [card, page] = await Promise.all([roadCard(guildId, puuid, 'donnie'), pageOf(guildId)])
    if (!card) {
      await interaction.editReply('Donnie is no longer linked here.')
      return
    }

    const view = await roadViewOf(card)
    const reply = await withPicture(roadPicture(page, puuid, view), () => renderRoad(view))
    await interaction.editReply(replyOptions(await withBoardLink(guildId, card, reply)))
  },
}
