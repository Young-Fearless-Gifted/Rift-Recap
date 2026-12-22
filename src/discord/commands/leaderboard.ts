import { MessageFlags, SlashCommandBuilder } from 'discord.js'
import { playerNames, weeklySquadLeaders } from '../../features/duo.ts'
import { withBoardLink } from '../boardLink.ts'
import { replyOptions } from '../poster.ts'
import { renderLeaderboard } from '../render/index.ts'
import type { Command } from './index.ts'

export const leaderboard: Command = {
  data: new SlashCommandBuilder()
    .setName('leaderboard')
    .setDescription('Weekly stat leaders from ranked games played together'),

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
    const leaders = await weeklySquadLeaders(guildId)
    const names = await playerNames(leaders.map((leader) => leader.puuid))
    const rows = leaders.map(({ puuid, ...leader }) => ({
      ...leader,
      gameName: names.get(puuid) ?? 'Unknown',
    }))

    await interaction.editReply(replyOptions(await withBoardLink(guildId, 'week', await renderLeaderboard({ rows }))))
  },
}
