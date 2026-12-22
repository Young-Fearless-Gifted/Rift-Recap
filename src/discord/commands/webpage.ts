import { randomBytes } from 'node:crypto'
import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js'
import { prisma } from '../../db.ts'
import { env } from '../../env.ts'
import { boardPageUrl } from '../render/tokens.ts'
import type { Command } from './index.ts'

/**
 * This server's private web page: on, replaced, or off.
 *
 * Off until someone who manages the server asks for it. The link is the only
 * key, so it is long, random and replaceable. Turning it on also puts a button
 * to it on the bot's cards here (`boardLink.ts`), so the server's own members
 * can open it. Riot allows a personal API key for a small private group and not
 * for public use, which is why there is no public listing of servers.
 */
export const webpage: Command = {
  data: new SlashCommandBuilder()
    .setName('webpage')
    .setDescription("Get a private link to this server's leaderboard page")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((option) =>
      option
        .setName('action')
        .setDescription('Leave empty to get the current link')
        .addChoices(
          { name: 'New link (the old one stops working)', value: 'replace' },
          { name: 'Turn the page off', value: 'off' },
        ),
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
    if (!env.WEB_BASE_URL) {
      await interaction.reply({
        content: 'The web page is not set up for this bot yet.',
        flags: MessageFlags.Ephemeral,
      })
      return
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral })
    const action = interaction.options.getString('action')

    if (action === 'off') {
      await prisma.guild.updateMany({ where: { id: guildId }, data: { webToken: null } })
      await interaction.editReply('The web page is off. The old link no longer works.')
      return
    }

    const current = await prisma.guild.findUnique({
      where: { id: guildId },
      select: { webToken: true },
    })
    const webToken =
      action === 'replace' || !current?.webToken
        ? randomBytes(24).toString('base64url')
        : current.webToken
    // Null when the bot was never added to this server, only user-installed.
    const name = interaction.guild?.name
    const data = { webToken, ...(name ? { name } : {}) }
    await prisma.guild.upsert({ where: { id: guildId }, create: { id: guildId, ...data }, update: data })

    await interaction.editReply(
      `${boardPageUrl(env.WEB_BASE_URL, webToken)}\n` +
        '-# My cards in this server now have a button that opens this page. ' +
        'Anyone with the link can see it, so keep it in this server. ' +
        'Pick **New link** to replace it.',
    )
  },
}
