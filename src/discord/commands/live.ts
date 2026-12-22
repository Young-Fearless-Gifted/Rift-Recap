import { MessageFlags, SlashCommandBuilder } from 'discord.js'
import { scheduler } from '../../poller/scheduler.ts'
import { withBoardLine } from '../boardLink.ts'
import type { Command } from './index.ts'

/** Reads and writes Postgres only — no Riot call. */
export const live: Command = {
  data: new SlashCommandBuilder()
    .setName('live')
    .setDescription('Check everyone right now instead of waiting for the next poll'),

  async execute(interaction) {
    const guildId = interaction.guildId
    if (!guildId) {
      await interaction.reply({
        content: 'Run this in a server, not a DM.',
        flags: MessageFlags.Ephemeral,
      })
      return
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral })
    const count = await scheduler.markGuildActive(guildId)

    const reply =
      count === 0
        ? 'Nobody has linked an account here yet. Run `/link` first.'
        : `Checking ${count} linked ${count === 1 ? 'account' : 'accounts'} now.`
    await interaction.editReply(await withBoardLine(guildId, 'games', reply))
  },
}
