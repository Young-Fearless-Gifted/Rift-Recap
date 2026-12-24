import { MessageFlags, SlashCommandBuilder } from 'discord.js'
import { latestRecap } from '../../sessions/recap.ts'
import { pageOf, withBoardLink } from '../boardLink.ts'
import { replyOptions } from '../poster.ts'
import { renderSessionRecap, withPicture } from '../render/index.ts'
import { recapPicture } from '../render/pictures.ts'
import type { Command } from './index.ts'

/** Postgres only — rebuilds the latest recap rather than storing the embed. */
export const recap: Command = {
  data: new SlashCommandBuilder()
    .setName('recap')
    .setDescription('How the last night of games went'),

  async execute(interaction) {
    const guildId = interaction.guildId
    if (!guildId) {
      await interaction.reply({
        content: 'Run this in a server, not a DM.',
        flags: MessageFlags.Ephemeral,
      })
      return
    }

    await interaction.deferReply()

    const night = await latestRecap(guildId)
    if (!night) {
      await interaction.editReply(
        'No recap yet. One posts by itself 90 minutes after a night with two or more games.',
      )
      return
    }

    const { sessionId, view } = night
    const picture = recapPicture(await pageOf(guildId), sessionId, view)
    const reply = await withPicture(picture, () => renderSessionRecap(view))
    await interaction.editReply(replyOptions(await withBoardLink(guildId, 'games', reply)))
  },
}
