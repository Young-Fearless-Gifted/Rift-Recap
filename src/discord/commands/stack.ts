import { MessageFlags, SlashCommandBuilder } from 'discord.js'
import { MIN_LINEUP_GAMES, playerNames, squadAppearances } from '../../features/duo.ts'
import { lineupChampions, stackSummaryFrom } from '../../features/duoRules.ts'
import { casterLine } from '../caster/lines.ts'
import { replyOptions } from '../poster.ts'
import { renderStack } from '../render/index.ts'
import type { Command } from './index.ts'

/** Postgres only — reads squad_games where every linked player was on one team. */
export const stack: Command = {
  data: new SlashCommandBuilder()
    .setName('stack')
    .setDescription('What the whole stack has done together, and the five that play it'),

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

    const appearances = await squadAppearances(guildId)
    const summary = stackSummaryFrom(appearances)
    const fullSquad = appearances.filter((appearance) => appearance.isFullSquad)

    const roster = summary.lineup?.puuids ?? []
    const names = await playerNames([...roster, ...summary.mvps.map((row) => row.puuid)])
    const named = (puuid: string): string => names.get(puuid) ?? 'Unknown'

    const lineup = summary.lineup
    const record = lineup ? `${lineup.wins}W ${lineup.losses}L` : ''

    const view = {
      games: summary.games,
      wins: summary.wins,
      losses: summary.losses,
      avgScore: summary.avgScore,
      bestFive: lineup
        ? {
            names: lineup.puuids.map(named),
            games: lineup.games,
            wins: lineup.wins,
            losses: lineup.losses,
            avgScore: lineup.avgScore,
            champions: lineupChampions(fullSquad, lineup.puuids),
            crowned: summary.crowned,
          }
        : null,
      minGamesToCrown: MIN_LINEUP_GAMES,
      // Crowned or not changes what there is to say, so it changes the line.
      casterLine: lineup
        ? casterLine(summary.crowned ? 'BEST_FIVE' : 'STACK_LINEUP', { record })
        : null,
      totals: summary.totals,
      bestRun: summary.bestRun,
      bestNight: summary.bestNight,
      mvps: summary.mvps.map((row) => ({ gameName: named(row.puuid), mvps: row.mvps })),
    }

    await interaction.editReply(replyOptions(await renderStack(view)))
  },
}
