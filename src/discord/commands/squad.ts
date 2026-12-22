import { MessageFlags, SlashCommandBuilder } from 'discord.js'
import { seasonStats } from '../../features/season.ts'
import { withBoardLink } from '../boardLink.ts'
import { replyOptions } from '../poster.ts'
import { championTags } from '../render/championEmoji.ts'
import { renderSquadTable } from '../render/index.ts'
import type { Command } from './index.ts'

/** Postgres only — tracked ranked totals per linked player. */
export const squad: Command = {
  data: new SlashCommandBuilder()
    .setName('squad')
    .setDescription('Tracked ranked games, records and MVPs'),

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

    const sorted = [...stats].sort((a, b) => b.games - a.games || a.gameName.localeCompare(b.gameName))
    const alsoPlayed = await Promise.all(sorted.map((stat) => championTags(stat.nextChampions)))

    const view = {
      rows: sorted
        .map((stat, index) => ({
          gameName: stat.gameName,
          games: stat.games,
          wins: stat.wins,
          losses: stat.games - stat.wins,
          mvps: stat.mvps,
          topChampion: stat.topChampion,
          mainRole: stat.mainRole,
          soloRank: stat.soloRank,
          alsoPlayed: alsoPlayed[index] ?? [],
        })),
    }

    await interaction.editReply(replyOptions(await withBoardLink(guildId, 'cards', await renderSquadTable(view))))
  },
}
