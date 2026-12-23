import { MessageFlags, SlashCommandBuilder, type ButtonInteraction } from 'discord.js'
import { stackView } from '../../features/duo.ts'
import { logger } from '../../logger.ts'
import { pageOf, withBoardLink } from '../boardLink.ts'
import type { StackView } from '../embeds.ts'
import { editReplyOptions, replyOptions, type Post } from '../poster.ts'
import type { BoardPage } from '../render/boardLinks.ts'
import { drawPicture, renderStack, withPicture } from '../render/index.ts'
import { stackPicture } from '../render/pictures.ts'
import { parseStackPageButton } from '../render/stackPager.ts'
import type { Command } from './index.ts'

/** One page of the reply: the picture, or the words with the same buttons. */
async function stackReply(guildId: string, requestedPage: number): Promise<Post> {
  const [page, view] = await Promise.all([pageOf(guildId), stackView(guildId, requestedPage)])
  const reply = await withPicture(stackPicture(page, view), () => renderStack(view))
  if (page) void prepareNeighbours(guildId, page, view)
  return withBoardLink(guildId, 'games', reply)
}

/**
 * Have the lineups on either side drawn while this one is being looked at.
 * Drawing takes the site about five seconds, which is a long time after a press.
 */
async function prepareNeighbours(guildId: string, page: BoardPage, { page: at = 0, totalLineups = 1 }: StackView): Promise<void> {
  try {
    for (const next of [at + 1, at - 1]) {
      if (next >= 0 && next < totalLineups) await drawPicture(stackPicture(page, await stackView(guildId, next)))
    }
  } catch (error) {
    logger.warn({ error, guildId }, 'could not prepare the next lineup; it will be drawn when asked for')
  }
}

/** Postgres only — reads squad_games where every linked player was on one team. */
export const stack: Command = {
  data: new SlashCommandBuilder()
    .setName('stack')
    .setDescription('What the whole stack has done together, and the five that play it'),

  async execute(interaction) {
    const guildId = interaction.guildId
    if (!guildId) {
      await interaction.reply({
        content: 'Run this in a server, not a DM.',
        flags: MessageFlags.Ephemeral,
      })
      return
    }

    await interaction.deferReply()

    await interaction.editReply(replyOptions(await stackReply(guildId, 0)))
  },
}

/** Handle Previous / Next clicks on a `/stack` card to browse other five-player lineups. */
export async function handleStackButton(interaction: ButtonInteraction): Promise<void> {
  const targetPage = parseStackPageButton(interaction.customId)
  if (targetPage === null) return

  const guildId = interaction.guildId
  if (!guildId) {
    await interaction.reply({
      content: 'Run this in a server, not a DM.',
      flags: MessageFlags.Ephemeral,
    })
    return
  }

  await interaction.deferUpdate()

  await interaction.editReply(editReplyOptions(await stackReply(guildId, targetPage)))
}
