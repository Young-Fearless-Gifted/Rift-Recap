import { MessageFlags, SlashCommandBuilder } from 'discord.js'
import { prisma } from '../../db.ts'
import { playersYear } from '../../features/awardRules.ts'
import { wrapped as yearOf } from '../../features/wrapped.ts'
import { pageOf, withBoardLink } from '../boardLink.ts'
import { replyOptions } from '../poster.ts'
import { renderWrapped, withPicture } from '../render/index.ts'
import { wrappedPicture } from '../render/pictures.ts'
import type { Command } from './index.ts'

/** The year so far, for one player or the whole server. Postgres only. */
export const wrapped: Command = {
  data: new SlashCommandBuilder()
    .setName('wrapped')
    .setDescription('The year in review: yours, a friend’s, or the whole server’s')
    .addUserOption((option) => option.setName('user').setDescription('Whose year (defaults to yours)'))
    .addBooleanOption((option) => option.setName('everyone').setDescription('The whole server’s year instead')),

  async execute(interaction) {
    const guildId = interaction.guildId
    if (!guildId) {
      await interaction.reply({ content: 'Run this in a server, not a DM.', flags: MessageFlags.Ephemeral })
      return
    }

    const everyone = interaction.options.getBoolean('everyone') ?? false
    const target = interaction.options.getUser('user') ?? interaction.user
    const membership = everyone
      ? null
      : await prisma.guildMember.findUnique({
          where: { guildId_discordUserId: { guildId, discordUserId: target.id } },
          select: { puuid: true },
        })
    if (!everyone && !membership) {
      await interaction.reply({
        content:
          target.id === interaction.user.id
            ? 'You have not linked an account yet. Run `/link`.'
            : `${target.username} has not linked an account here.`,
        flags: MessageFlags.Ephemeral,
      })
      return
    }

    await interaction.deferReply()
    const puuid = membership?.puuid
    const [view, page] = await Promise.all([
      yearOf(guildId, playersYear(new Date()), puuid),
      pageOf(guildId),
    ])
    if (!view) {
      await interaction.editReply('No games on record this year yet.')
      return
    }

    const reply = await withPicture(wrappedPicture(page, view, puuid), () => renderWrapped(view))
    await interaction.editReply(replyOptions(await withBoardLink(guildId, 'cards', reply)))
  },
}
