import { MessageFlags, SlashCommandBuilder } from 'discord.js'
import { Prisma } from '../../generated/client.ts'
import { prisma } from '../../db.ts'
import { parseRiotId } from '../../riot/riotId.ts'
import { reprocessRecent } from '../../matches/processMatch.ts'
import { scheduler } from '../../poller/scheduler.ts'
import { riot } from '../../riot/riot.ts'
import type { Command } from './index.ts'

/** Opt-in. Nothing about a player is tracked until this runs. */
export const link: Command = {
  data: new SlashCommandBuilder()
    .setName('link')
    .setDescription('Link your Riot account so your games get recapped')
    .addStringOption((option) =>
      option
        .setName('riot_id')
        .setDescription('Your Riot ID, for example Name#TAG')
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

    // The Riot lookup is a network call, so acknowledge within Discord's 3s window.
    await interaction.deferReply({ flags: MessageFlags.Ephemeral })

    const { gameName, tagLine } = parseRiotId(interaction.options.getString('riot_id', true))
    const account = await riot.getAccountByRiotId(gameName, tagLine)

    try {
      await prisma.$transaction([
        prisma.guild.upsert({
          where: { id: guildId },
          create: { id: guildId },
          update: {},
        }),
        prisma.player.upsert({
          where: { puuid: account.puuid },
          create: {
            puuid: account.puuid,
            gameName: account.gameName,
            tagLine: account.tagLine,
          },
          // Riot IDs can be changed by their owner, so refresh them on every link.
          update: { gameName: account.gameName, tagLine: account.tagLine },
        }),
        prisma.guildMember.upsert({
          where: {
            guildId_discordUserId: { guildId, discordUserId: interaction.user.id },
          },
          create: { guildId, discordUserId: interaction.user.id, puuid: account.puuid },
          update: { puuid: account.puuid },
        }),
      ])
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        await interaction.editReply(
          `**${account.gameName}#${account.tagLine}** is already linked by someone else in this server.`,
        )
        return
      }
      throw error
    }

    // Put the new player in front of the poller now, not at the next restart.
    await scheduler.refresh()

    // Matches stored before this link were deduped away by the poller, so this
    // player has no rows in them. Score them now; posting stays off.
    await reprocessRecent()

    await interaction.editReply(
      `Linked to **${account.gameName}#${account.tagLine}**. Your ranked games will be recapped from now on.`,
    )
  },
}
