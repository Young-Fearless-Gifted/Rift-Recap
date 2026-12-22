import { MessageFlags, SlashCommandBuilder, type ButtonInteraction } from 'discord.js'
import {
  MIN_LINEUP_GAMES,
  matchTeamObjectives,
  playerNames,
  squadAppearances,
} from '../../features/duo.ts'
import {
  featuredLineupGame,
  mostPlayedLineup,
  stackMilestonesFor,
  stackSummaryFrom,
} from '../../features/duoRules.ts'
import type { StackView } from '../embeds.ts'
import { withBoardLink } from '../boardLink.ts'
import { editReplyOptions, replyOptions } from '../poster.ts'
import { renderStack } from '../render/index.ts'
import { parseStackPageButton } from '../render/stackPager.ts'
import type { Command } from './index.ts'

/** Build one page of `/stack` from Postgres alone — never calls Riot. */
export async function buildStackView(guildId: string, requestedPage = 0): Promise<StackView> {
  const appearances = await squadAppearances(guildId)
  const summary = stackSummaryFrom(appearances)
  const totalLineups = summary.lineups.length
  const page = totalLineups === 0 ? 0 : Math.max(0, Math.min(requestedPage, totalLineups - 1))
  const lineup = summary.lineups[page] ?? null
  const mostPlayedKey = mostPlayedLineup(summary.lineups)?.puuids.join('|') ?? null

  const roster = lineup?.puuids ?? []
  const names = await playerNames(roster)
  const named = (puuid: string): string => names.get(puuid) ?? 'Unknown'

  const game = lineup ? featuredLineupGame(appearances, roster) : null
  const objectives =
    game && game.teamId !== undefined
      ? await matchTeamObjectives(game.matchId, game.teamId)
      : null
  const mvpRow = game?.players.find((row) => row.isMvp)

  return {
    games: summary.games,
    wins: summary.wins,
    losses: summary.losses,
    avgScore: summary.avgScore,
    page,
    totalLineups,
    bestFive: lineup
      ? {
          names: lineup.puuids.map(named),
          games: lineup.games,
          wins: lineup.wins,
          losses: lineup.losses,
          avgScore: lineup.avgScore,
          hours: lineup.hours,
          bestRun: lineup.bestRun,
          lastPlayedAt: lineup.lastPlayedAt,
          milestones: stackMilestonesFor(lineup),
          featuredGame: game
            ? {
                win: game.win,
                avgScore: game.avgScore,
                startedAt: game.startedAt,
                durationS: game.durationS,
                queueId: game.queueId,
                mvpName: mvpRow ? named(mvpRow.puuid) : undefined,
                objectives: objectives ?? undefined,
                players: game.players.map((row) => ({
                  gameName: named(row.puuid),
                  champion: row.champion,
                  role: row.role ?? null,
                  isMvp: row.isMvp ?? false,
                })),
              }
            : undefined,
          crowned: summary.crowned && page === 0,
          isMostPlayed: mostPlayedKey !== null && lineup.puuids.join('|') === mostPlayedKey,
        }
      : null,
    minGamesToCrown: MIN_LINEUP_GAMES,
    totals: summary.totals,
    bestRun: summary.bestRun,
  }
}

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

    const view = await buildStackView(guildId, 0)
    await interaction.editReply(replyOptions(await withBoardLink(guildId, 'games', await renderStack(view))))
  },
}

/** Handle Previous / Next clicks on a `/stack` card to browse other five-player lineups. */
export async function handleStackButton(interaction: ButtonInteraction): Promise<void> {
  const targetPage = parseStackPageButton(interaction.customId)
  if (targetPage === null) return

  const guildId = interaction.guildId
  if (!guildId) {
    await interaction.reply({
      content: 'Run this in a server, not a DM.',
      flags: MessageFlags.Ephemeral,
    })
    return
  }

  await interaction.deferUpdate()

  const view = await buildStackView(guildId, targetPage)
  await interaction.editReply(editReplyOptions(await withBoardLink(guildId, 'games', await renderStack(view))))
}
