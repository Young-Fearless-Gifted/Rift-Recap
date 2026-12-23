import { MessageFlags, SlashCommandBuilder } from 'discord.js'
import { Prisma } from '../../generated/client.ts'
import { prisma } from '../../db.ts'
import { parseRiotId } from '../../riot/riotId.ts'
import { backfillPlayer } from '../../matches/backfill.ts'
import { scheduler } from '../../poller/scheduler.ts'
import { riot } from '../../riot/riot.ts'
import { withBoardLine } from '../boardLink.ts'
import { RIOT_DISCLAIMER } from '../render/tokens.ts'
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

    // Tracking starts when they opt in. Someone who unlinked everywhere and is
    // now back starts from today too, so the gap in between is not read.
    const isTracked = (await prisma.guildMember.count({ where: { puuid: account.puuid } })) > 0
    const startFrom = { historyCheckedAt: new Date() }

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
            ...startFrom,
          },
          // Riot IDs can be changed by their owner, so refresh them on every link.
          update: {
            gameName: account.gameName,
            tagLine: account.tagLine,
            ...(isTracked ? {} : startFrom),
          },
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

    // Say it worked before the slow part. Reading their history takes about
    // twenty Riot calls, and they should not watch a spinner for it.
    await interaction.editReply(
      `Linked to **${account.gameName}#${account.tagLine}**. ` +
        'Reading your recent ranked games — one moment.',
    )

    const caught = await backfillPlayer(guildId, account.puuid)

    const parts = [
      caught.scored > 0
        ? `Found **${caught.scored}** tracked game${caught.scored === 1 ? '' : 's'}` +
          (caught.stored > 0 ? ` (${caught.stored} newly fetched)` : '')
        : 'No ranked games in your recent history yet',
    ]
    if (caught.rankFound) parts.push('rank is on your profile')
    if (caught.records > 0) {
      parts.push(`you took **${caught.records}** server record${caught.records === 1 ? '' : 's'}`)
    }
    if (caught.milestones > 0) {
      parts.push(`**${caught.milestones}** milestone${caught.milestones === 1 ? '' : 's'} backdated`)
    }

    if (caught.cards > 0) {
      parts.push(`**${caught.cards}** moment card${caught.cards === 1 ? '' : 's'} in your binder`)
    }

    const reply =
      `Linked to **${account.gameName}#${account.tagLine}**.\n` +
      `${parts.join(' · ')}.\n` +
      '-# Nothing was posted to the channel — history stays quiet. ' +
      'Try `/profile`, or make your card yours with `/card`.\n' +
      `-# ${RIOT_DISCLAIMER}`
    // They have a card of their own on the page once there is a game to put on it.
    await interaction.editReply(
      await withBoardLine(guildId, caught.scored > 0 ? account : 'cards', reply),
    )
  },
}
