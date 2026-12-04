import { ChannelType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js'
import { prisma } from '../../db.ts'
import type { Command } from './index.ts'

/** Where every automatic post goes: squad reports, alerts, recaps, awards. */
export const setchannel: Command = {
  data: new SlashCommandBuilder()
    .setName('setchannel')
    .setDescription('Pick the channel where Rift Recap posts')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((option) =>
      option
        .setName('channel')
        .setDescription('The text channel to post in')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(true),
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

    const channel = interaction.options.getChannel('channel', true)

    await prisma.guild.upsert({
      where: { id: guildId },
      create: { id: guildId, reportChannelId: channel.id },
      update: { reportChannelId: channel.id },
    })

    await interaction.reply({
      content: `Reports will be posted in <#${channel.id}>.`,
      flags: MessageFlags.Ephemeral,
    })
  },
}
