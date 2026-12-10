import { MessageFlags, SlashCommandBuilder } from 'discord.js'
import { weeklySpotlight } from '../../features/season.ts'
import { replyOptions } from '../poster.ts'
import { renderSpotlight } from '../render/index.ts'
import type { Command } from './index.ts'

/** The highest single-game performance score in the last seven days. */
export const spotlight: Command = {
  data: new SlashCommandBuilder()
    .setName('spotlight')
    .setDescription('Spotlight a standout game from the last seven days'),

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
    const view = await weeklySpotlight(guildId)

    await interaction.editReply(replyOptions(await renderSpotlight(view)))
  },
}
