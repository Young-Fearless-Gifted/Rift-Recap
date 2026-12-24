import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  SlashCommandBuilder,
  type ButtonInteraction,
} from 'discord.js'
import { prisma } from '../../db.ts'
import { recordTypedGames, removeTypedGames } from '../../sessions/sessions.ts'
import { withBoardLine } from '../boardLink.ts'
import { list, proudRecord, queueName } from '../render/tokens.ts'
import type { Command } from './index.ts'

const MAYHEM = 2400
const MOST_GAMES = 20
const FRIENDS = ['friend', 'friend_2', 'friend_3', 'friend_4'] as const

const UNDO = /^mayhem:undo:(\w+)$/

/** The typed games an Undo button is for, or null when it is some other button. */
export const parseMayhemUndo = (customId: string): string | null => UNDO.exec(customId)?.[1] ?? null

const undoRow = (id: string): ActionRowBuilder<ButtonBuilder> =>
  new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`mayhem:undo:${id}`).setLabel('Undo').setStyle(ButtonStyle.Secondary),
  )

/**
 * ARAM: Mayhem, typed in by hand. Riot leaves it out of match history and
 * refuses to hand over the games, so the people who played them have to say.
 */
export const mayhem: Command = {
  data: new SlashCommandBuilder()
    .setName('mayhem')
    .setDescription('Add ARAM: Mayhem games to tonight’s recap. Riot keeps them hidden from the bot')
    .addIntegerOption((option) =>
      option.setName('wins').setDescription('How many you won').setMinValue(0).setMaxValue(MOST_GAMES).setRequired(true),
    )
    .addIntegerOption((option) =>
      option.setName('losses').setDescription('How many you lost').setMinValue(0).setMaxValue(MOST_GAMES).setRequired(true),
    )
    .addUserOption((option) => option.setName(FRIENDS[0]).setDescription('Who you played with').setRequired(true))
    .addUserOption((option) => option.setName(FRIENDS[1]).setDescription('Who else was there'))
    .addUserOption((option) => option.setName(FRIENDS[2]).setDescription('Who else was there'))
    .addUserOption((option) => option.setName(FRIENDS[3]).setDescription('Who else was there')),

  async execute(interaction) {
    const guildId = interaction.guildId
    if (!guildId) {
      await interaction.reply({ content: 'Run this in a server, not a DM.', flags: MessageFlags.Ephemeral })
      return
    }

    const wins = interaction.options.getInteger('wins', true)
    const losses = interaction.options.getInteger('losses', true)
    const friends = FRIENDS.flatMap((name) => interaction.options.getUser(name) ?? [])
    const ids = new Set([interaction.user, ...friends].map((user) => user.id))
    const members = await prisma.guildMember.findMany({
      where: { guildId, discordUserId: { in: [...ids] } },
      select: { puuid: true, discordUserId: true, player: { select: { gameName: true } } },
    })

    const problem = !members.some((member) => member.discordUserId === interaction.user.id)
      ? 'You have not linked an account yet. Run `/link`.'
      : wins + losses === 0
        ? 'Type how many you won and how many you lost.'
        : members.length < 2
          ? 'Someone you played with has to be linked here too. They can run `/link`.'
          : null
    if (problem) {
      await interaction.reply({ content: problem, flags: MessageFlags.Ephemeral })
      return
    }

    const games = `${wins + losses} ${queueName(MAYHEM)} game${wins + losses === 1 ? '' : 's'}`
    const id = await recordTypedGames(guildId, {
      queueId: MAYHEM, wins, losses, puuids: members.map((member) => member.puuid),
    })
    if (!id) {
      await interaction.reply({ content: 'Someone added those already.', flags: MessageFlags.Ephemeral })
      return
    }

    const names = members.map((member) => member.player.gameName).sort((a, b) => a.localeCompare(b))
    const lines = [
      [`**${games}** for ${list(names)}`, proudRecord(wins, losses)].filter(Boolean).join(' · '),
      'They count toward tonight’s recap.',
      ...(members.length < ids.size ? ['-# Only linked accounts are counted.'] : []),
    ]
    await interaction.reply({
      content: await withBoardLine(guildId, 'games', lines.join('\n')),
      components: [undoRow(id)],
    })
  },
}

/** Take the games back out. Anyone who was in them can. */
export async function handleMayhemUndo(interaction: ButtonInteraction): Promise<void> {
  const id = parseMayhemUndo(interaction.customId)
  if (!id || !interaction.guildId) return

  const member = await prisma.guildMember.findUnique({
    where: { guildId_discordUserId: { guildId: interaction.guildId, discordUserId: interaction.user.id } },
    select: { puuid: true },
  })
  if (member && (await removeTypedGames(id, member.puuid))) {
    await interaction.update({ content: 'Taken back out.', components: [] })
    return
  }
  await interaction.reply({
    content: 'Only someone who was in them can undo it, and only until the recap goes out.',
    flags: MessageFlags.Ephemeral,
  })
}
