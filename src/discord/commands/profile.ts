import { MessageFlags, SlashCommandBuilder } from 'discord.js'
import { prisma } from '../../db.ts'
import { playerCard } from '../../features/playerCard.ts'
import { pageOf, withBoardButton } from '../boardLink.ts'
import { replyOptions } from '../poster.ts'
import { renderProfile, withPicture } from '../render/index.ts'
import { profilePicture } from '../render/pictures.ts'
import { opggProfileUrl } from '../render/tokens.ts'
import type { Command } from './index.ts'

/** Postgres only. Their card, their collection and their quests, as one picture. */
export const profile: Command = {
  data: new SlashCommandBuilder()
    .setName('profile')
    .setDescription('Your player card, collection and quests')
    .addUserOption((option) =>
      option.setName('user').setDescription('Whose profile (defaults to you)'),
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

    const target = interaction.options.getUser('user') ?? interaction.user

    const membership = await prisma.guildMember.findUnique({
      where: { guildId_discordUserId: { guildId, discordUserId: target.id } },
      select: { puuid: true },
    })
    if (!membership) {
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
    const { puuid } = membership
    const [card, page] = await Promise.all([playerCard(guildId, puuid), pageOf(guildId)])
    if (!card) {
      await interaction.editReply('That player is no longer linked here.')
      return
    }

    const view = { ...card, opggUrl: opggProfileUrl(card.gameName, card.tagLine) }
    const reply = await withPicture(profilePicture(page, puuid, view), () => renderProfile(view))
    await interaction.editReply(replyOptions(await withBoardButton(guildId, card, reply)))
  },
}
