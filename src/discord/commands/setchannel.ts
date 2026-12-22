import { ChannelType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js'
import { prisma } from '../../db.ts'
import { REQUIRED_POST_PERMISSIONS, inviteUrl } from '../permissions.ts'
import { withBoardLine } from '../boardLink.ts'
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

    const refuse = async (content: string): Promise<void> => {
      await interaction.reply({ content, flags: MessageFlags.Ephemeral })
    }

    // The app is user-installable, so this command can run in a server the bot
    // itself was never added to. Storing a channel it cannot reach leaves the
    // database looking configured while the channel stays silent — and because
    // every automatic post is written-then-sent behind a freshness window, a
    // report that fails to send is never retried. Check before writing.
    const guild = interaction.guild
    if (!guild) {
      await refuse(
        'I am not in this server, so I cannot post here. ' +
          `Add me first: ${inviteUrl(interaction.client.application.id)}`,
      )
      return
    }

    const picked = interaction.options.getChannel('channel', true)
    const channel = await guild.channels.fetch(picked.id).catch(() => null)
    if (!channel?.isTextBased()) {
      await refuse(`I cannot see <#${picked.id}>. Pick a text channel I have access to.`)
      return
    }

    const me = await guild.members.fetchMe()
    const permissions = channel.permissionsFor(me)
    const missing = REQUIRED_POST_PERMISSIONS.filter((entry) => !permissions?.has(entry.flag)).map(
      (entry) => entry.label,
    )
    if (missing.length > 0) {
      await refuse(
        `I am missing ${missing.join(', ')} in <#${channel.id}>. ` +
          'Grant those and run this again.',
      )
      return
    }

    await prisma.guild.upsert({
      where: { id: guildId },
      create: { id: guildId, reportChannelId: channel.id },
      update: { reportChannelId: channel.id },
    })

    await interaction.reply({
      content: await withBoardLine(guildId, 'games', `Reports will be posted in <#${channel.id}>.`),
      flags: MessageFlags.Ephemeral,
    })
  },
}
