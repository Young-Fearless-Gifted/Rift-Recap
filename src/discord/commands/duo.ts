import { MessageFlags, SlashCommandBuilder } from 'discord.js'
import { prisma } from '../../db.ts'
import {
  MIN_DUO_GAMES,
  crownedDuo,
  duoBetween,
  duoCard,
  duoRecords,
  listedDuos,
  playerNames,
} from '../../features/duo.ts'
import type { DuoPairView } from '../embeds.ts'
import { pageOf, withBoardLink } from '../boardLink.ts'
import { replyOptions } from '../poster.ts'
import { renderDuoBoard, renderDuoDetail, withPicture } from '../render/index.ts'
import { duoPicture } from '../render/pictures.ts'
import type { Command } from './index.ts'

/** Postgres only — an aggregate over performances joined to squad_games. */
export const duo: Command = {
  data: new SlashCommandBuilder()
    .setName('duo')
    .setDescription('How well pairs play together in this server')
    .addUserOption((option) =>
      option.setName('user').setDescription('Show just your record with this person'),
    ),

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

    const records = await duoRecords(guildId)
    const target = interaction.options.getUser('user')

    if (target) {
      if (target.id === interaction.user.id) {
        await interaction.editReply('Pick someone else — you cannot duo with yourself.')
        return
      }

      const memberships = await prisma.guildMember.findMany({
        where: { guildId, discordUserId: { in: [interaction.user.id, target.id] } },
        select: { discordUserId: true, puuid: true },
      })
      const mine = memberships.find((row) => row.discordUserId === interaction.user.id)
      const theirs = memberships.find((row) => row.discordUserId === target.id)

      if (!mine) {
        await interaction.editReply('You have not linked an account yet. Run `/link`.')
        return
      }
      if (!theirs) {
        await interaction.editReply(`${target.username} has not linked an account here.`)
        return
      }

      const pair = duoBetween(records, mine.puuid, theirs.puuid)
      if (!pair) {
        await interaction.editReply(
          `No ranked games together yet. Queue up with ${target.username} and this fills in.`,
        )
        return
      }

      const [names, bestMatch] = await Promise.all([
        playerNames(pair.puuids),
        pair.bestMatchId
          ? prisma.match.findUnique({
              where: { matchId: pair.bestMatchId },
              select: {
                queueId: true,
                startedAt: true,
                performances: {
                  where: { puuid: { in: [...pair.puuids] } },
                  select: { puuid: true, champion: true },
                },
              },
            })
          : null,
      ])
      const bestChampions = new Map(bestMatch?.performances.map((row) => [row.puuid, row.champion]))
      const detail = {
        nameA: names.get(pair.puuids[0]) ?? 'Unknown',
        nameB: names.get(pair.puuids[1]) ?? 'Unknown',
        games: pair.games,
        wins: pair.wins,
        losses: pair.losses,
        avgScore: pair.avgScore,
        bestGame: bestMatch
          ? {
              queueId: bestMatch.queueId,
              startedAt: bestMatch.startedAt,
              avgScore: pair.bestAvgScore,
              championA: bestChampions.get(pair.puuids[0]),
              championB: bestChampions.get(pair.puuids[1]),
            }
          : null,
      }

      const asked = [mine.puuid, theirs.puuid] as const
      const [page, card] = await Promise.all([pageOf(guildId), duoCard(guildId, asked)])
      const reply = await withPicture(
        card && duoPicture(page, card, { pair: asked }),
        () => renderDuoDetail(detail),
      )
      await interaction.editReply(replyOptions(await withBoardLink(guildId, 'duos', reply)))
      return
    }

    if (records.length === 0) {
      await interaction.editReply(
        'No squad games recorded yet. Once two linked players queue on the same team, their duo stats land here.',
      )
      return
    }

    const listed = listedDuos(records)
    const crowned = crownedDuo(records)
    const names = await playerNames(records.flatMap((pair) => [...pair.puuids]))

    const toView = (pair: (typeof records)[number]): DuoPairView => ({
      nameA: names.get(pair.puuids[0]) ?? 'Unknown',
      nameB: names.get(pair.puuids[1]) ?? 'Unknown',
      games: pair.games,
      wins: pair.wins,
      losses: pair.losses,
      avgScore: pair.avgScore,
    })

    const crownedView = crowned ? toView(crowned) : null

    const board = {
      pairs: listed.filter((pair) => pair !== crowned).map(toView),
      crowned: crownedView,
      minGamesToCrown: MIN_DUO_GAMES,
    }

    const [page, card] = await Promise.all([pageOf(guildId), duoCard(guildId)])
    const reply = await withPicture(
      card && duoPicture(page, card, { others: board.pairs }),
      () => renderDuoBoard(board),
    )
    await interaction.editReply(replyOptions(await withBoardLink(guildId, 'duos', reply)))
  },
}
