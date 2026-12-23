import { MessageFlags, SlashCommandBuilder } from 'discord.js'
import { buildSessionRecapView, latestRecappedSession } from '../../sessions/recap.ts'
import { pageOf, withBoardLink } from '../boardLink.ts'
import { replyOptions } from '../poster.ts'
import { renderSessionRecap, withPicture } from '../render/index.ts'
import { recapPicture } from '../render/pictures.ts'
import type { Command } from './index.ts'

/** Postgres only — rebuilds the latest recap rather than storing the embed. */
export const recap: Command = {
  data: new SlashCommandBuilder()
    .setName('recap')
    .setDescription('Re-post the most recent session recap'),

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

    const sessionId = await latestRecappedSession(guildId)
    if (!sessionId) {
      await interaction.editReply(
        'No session has been recapped yet. One posts automatically once a squad session goes quiet.',
      )
      return
    }

    const view = await buildSessionRecapView(sessionId)
    if (!view) {
      await interaction.editReply('That session has no scored games to recap.')
      return
    }

    const picture = recapPicture(await pageOf(guildId), sessionId, view)
    const reply = await withPicture(picture, () => renderSessionRecap(view))
    await interaction.editReply(replyOptions(await withBoardLink(guildId, 'games', reply)))
  },
}
