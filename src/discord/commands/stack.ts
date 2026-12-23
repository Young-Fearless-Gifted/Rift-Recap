import { MessageFlags, SlashCommandBuilder, type ButtonInteraction } from 'discord.js'
import { stackView } from '../../features/duo.ts'
import { pageOf, withBoardLink } from '../boardLink.ts'
import { editReplyOptions, replyOptions, type Post } from '../poster.ts'
import { renderStack, withPicture } from '../render/index.ts'
import { stackPicture } from '../render/pictures.ts'
import { parseStackPageButton } from '../render/stackPager.ts'
import type { Command } from './index.ts'

/** One page of the reply: the picture, or the words with the same buttons. */
async function stackReply(guildId: string, requestedPage: number): Promise<Post> {
  const [page, view] = await Promise.all([pageOf(guildId), stackView(guildId, requestedPage)])
  const reply = await withPicture(stackPicture(page, view), () => renderStack(view))
  return withBoardLink(guildId, 'games', reply)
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
