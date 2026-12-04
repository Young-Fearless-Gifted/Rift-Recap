import { MessageFlags, SlashCommandBuilder } from 'discord.js'
import { MIN_LINEUP_GAMES, playerNames, stackSummary } from '../../features/duo.ts'
import { casterLine } from '../caster/lines.ts'
import { stackEmbed } from '../embeds.ts'
import type { Command } from './index.ts'

/** Postgres only — reads squad_games where every linked player was on one team. */
export const stack: Command = {
  data: new SlashCommandBuilder()
    .setName('stack')
    .setDescription('Full Squad record, average team score and the Best Five lineup'),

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

    const summary = await stackSummary(guildId)
    const names = summary.bestFive ? await playerNames(summary.bestFive.puuids) : new Map()

    const lineup = summary.bestFive
      ? summary.bestFive.puuids.map((puuid) => names.get(puuid) ?? 'Unknown')
      : []

    await interaction.editReply({
      embeds: [
        stackEmbed({
          games: summary.games,
          wins: summary.wins,
          losses: summary.losses,
          avgScore: summary.avgScore,
          bestFive: summary.bestFive
            ? {
                names: lineup,
                games: summary.bestFive.games,
                wins: summary.bestFive.wins,
                losses: summary.bestFive.losses,
                avgScore: summary.bestFive.avgScore,
              }
            : null,
          minGamesToCrown: MIN_LINEUP_GAMES,
          casterLine: summary.bestFive
            ? casterLine('BEST_FIVE', {
                lineup: lineup.join(', '),
                record: `${summary.bestFive.wins}W ${summary.bestFive.losses}L`,
              })
            : null,
        }),
      ],
    })
  },
}
