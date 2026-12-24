import { MessageFlags, SlashCommandBuilder } from 'discord.js'
import { prisma } from '../../db.ts'
import { roadCard, type RoadCard } from '../../features/road.ts'
import { GOALS, isGoal, tierName } from '../../features/roadRules.ts'
import { pageOf, withBoardLink } from '../boardLink.ts'
import type { RoadView } from '../embeds.ts'
import { replyOptions } from '../poster.ts'
import { championTags } from '../render/championEmoji.ts'
import { renderRoad, withPicture } from '../render/index.ts'
import { roadPicture } from '../render/pictures.ts'
import { opggProfileUrl } from '../render/tokens.ts'
import type { Command } from './index.ts'

/** The card with a small icon beside each champion, for when it is said in words. */
export async function roadViewOf(card: RoadCard): Promise<RoadView> {
  const tags = await championTags(card.games.map((game) => game.champion))
  return {
    ...card,
    games: card.games.map((game, index) => ({ ...game, championTag: tags[index] ?? game.champion })),
    opggUrl: opggProfileUrl(card.gameName, card.tagLine),
  }
}

/** Anyone's climb to a rank they picked. Postgres only. */
export const road: Command = {
  data: new SlashCommandBuilder()
    .setName('road')
    .setDescription('Your climb: the LP left to your goal, and how you are playing on the way')
    .addStringOption((option) =>
      option
        .setName('goal')
        .setDescription('The rank you are climbing to. It stays set until you change it')
        .addChoices(...GOALS.map((goal) => ({ name: tierName(goal), value: goal }))),
    )
    .addUserOption((option) => option.setName('user').setDescription('Whose road (defaults to yours)')),

  async execute(interaction) {
    const guildId = interaction.guildId
    if (!guildId) {
      await interaction.reply({ content: 'Run this in a server, not a DM.', flags: MessageFlags.Ephemeral })
      return
    }

    const target = interaction.options.getUser('user') ?? interaction.user
    const goal = interaction.options.getString('goal')
    if (goal && target.id !== interaction.user.id) {
      await interaction.reply({ content: 'You can only set your own goal.', flags: MessageFlags.Ephemeral })
      return
    }

    const key = { guildId_discordUserId: { guildId, discordUserId: target.id } }
    const membership = await prisma.guildMember.findUnique({ where: key, select: { puuid: true } })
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
    if (isGoal(goal)) await prisma.guildMember.update({ where: key, data: { goalTier: goal } })

    const { puuid } = membership
    const [card, page] = await Promise.all([roadCard(guildId, puuid), pageOf(guildId)])
    if (!card) {
      await interaction.editReply('That player is no longer linked here.')
      return
    }

    const view = await roadViewOf(card)
    const reply = await withPicture(roadPicture(page, puuid, view), () => renderRoad(view))
    await interaction.editReply(replyOptions(await withBoardLink(guildId, card, reply)))
  },
}
