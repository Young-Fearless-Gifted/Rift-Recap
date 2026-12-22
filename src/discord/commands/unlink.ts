import { MessageFlags, SlashCommandBuilder } from 'discord.js'
import { prisma } from '../../db.ts'
import { scheduler } from '../../poller/scheduler.ts'
import { withBoardLine } from '../boardLink.ts'
import type { Command } from './index.ts'

/** Opting back out. Past performances stay, but nothing new is tracked. */
export const unlink: Command = {
  data: new SlashCommandBuilder()
    .setName('unlink')
    .setDescription('Stop tracking your Riot account in this server'),

  async execute(interaction) {
    const guildId = interaction.guildId
    if (!guildId) {
      await interaction.reply({
        content: 'Run this in a server, not a DM.',
        flags: MessageFlags.Ephemeral,
      })
      return
    }

    const { count } = await prisma.guildMember.deleteMany({
      where: { guildId, discordUserId: interaction.user.id },
    })

    const reply =
      count > 0
        ? 'Unlinked. Nothing new will be tracked for you in this server.'
        : 'You have no linked account in this server.'
    await interaction.reply({
      content: await withBoardLine(guildId, 'cards', reply),
      flags: MessageFlags.Ephemeral,
    })

    // Take them out of the poll queue now, not at the next restart.
    if (count > 0) await scheduler.refresh()
  },
}
