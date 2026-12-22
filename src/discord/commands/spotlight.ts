import { MessageFlags, SlashCommandBuilder } from 'discord.js'
import { prisma } from '../../db.ts'
import { weeklySpotlight } from '../../features/season.ts'
import { matchSummary } from '../../riot/schemas.ts'
import { withBoardLink } from '../boardLink.ts'
import { replyOptions } from '../poster.ts'
import { buildIdsOf, describeBuild } from '../render/build.ts'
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
    const game = await weeklySpotlight(guildId)
    const raw = game
      ? await prisma.match.findUnique({ where: { matchId: game.matchId }, select: { raw: true } })
      : null
    const parsed = raw ? matchSummary.safeParse(raw.raw) : null
    const participant = parsed?.success
      ? parsed.data.info.participants.find((p) => p.puuid === game?.puuid)
      : undefined
    const view = game
      ? { ...game, build: participant ? await describeBuild(buildIdsOf(participant)) : null }
      : null

    await interaction.editReply(replyOptions(await withBoardLink(guildId, 'week', await renderSpotlight(view))))
  },
}
