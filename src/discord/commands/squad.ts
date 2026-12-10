import { MessageFlags, SlashCommandBuilder } from 'discord.js'
import { seasonStats } from '../../features/season.ts'
import { replyOptions } from '../poster.ts'
import { renderSquadTable } from '../render/index.ts'
import type { Command } from './index.ts'

/** Postgres only — season totals per linked player. */
export const squad: Command = {
  data: new SlashCommandBuilder()
    .setName('squad')
    .setDescription('Season table: games, record, average score and MVPs'),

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
    const stats = await seasonStats(guildId)

    const view = {
      rows: [...stats]
        .sort((a, b) => b.games - a.games || a.gameName.localeCompare(b.gameName))
        .map((stat) => ({
          gameName: stat.gameName,
          games: stat.games,
          wins: stat.wins,
          losses: stat.games - stat.wins,
          avgScore: stat.avgScore,
          mvps: stat.mvps,
          topChampion: stat.topChampion,
        })),
    }

    await interaction.editReply(replyOptions(await renderSquadTable(view)))
  },
}
