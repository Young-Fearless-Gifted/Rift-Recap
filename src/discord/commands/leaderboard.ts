import { MessageFlags, SlashCommandBuilder } from 'discord.js'
import { LEADERBOARD_MIN_GAMES, leaderboardRows, seasonStats } from '../../features/season.ts'
import { replyOptions } from '../poster.ts'
import { renderLeaderboard } from '../render/index.ts'
import type { Command } from './index.ts'

/**
 * Average performance score across tracked games.
 *
 * Top list only, with a games minimum — never a full ranking of the server and
 * never a worst-of table. The number is a performance score, not a rating.
 */
export const leaderboard: Command = {
  data: new SlashCommandBuilder()
    .setName('leaderboard')
    .setDescription('Best average performance score in this server'),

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
    const rows = leaderboardRows(await seasonStats(guildId))

    const view = {
      rows: rows.map((row) => ({
        gameName: row.gameName,
        games: row.games,
        avgScore: row.avgScore,
      })),
      minGames: LEADERBOARD_MIN_GAMES,
    }

    await interaction.editReply(replyOptions(await renderLeaderboard(view)))
  },
}
