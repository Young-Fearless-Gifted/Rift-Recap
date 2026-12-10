import { MessageFlags, SlashCommandBuilder } from 'discord.js'
import { weeklySpotlight } from '../../features/season.ts'
import { replyOptions } from '../poster.ts'
import { renderLeaderboard } from '../render/index.ts'
import type { Command } from './index.ts'

/** The highest single-game performance score in the last seven days. */
export const leaderboard: Command = {
  data: new SlashCommandBuilder()
    .setName('leaderboard')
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
    const game = await weeklySpotlight(guildId)
    const view = game ? { ...game, ...game.match, gameName: game.player.gameName } : null

    await interaction.editReply(replyOptions(await renderLeaderboard(view)))
  },
}
