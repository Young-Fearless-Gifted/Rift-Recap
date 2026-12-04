import { MessageFlags, SlashCommandBuilder } from 'discord.js'
import { RECORD_LABELS, formatRecordValue, type RecordKey } from '../../features/alertRules.ts'
import { currentRecords } from '../../features/records.ts'
import { recordsEmbed } from '../embeds.ts'
import type { Command } from './index.ts'

/** A fixed order, so the hall of fame does not shuffle between calls. */
const ORDER: readonly RecordKey[] = [
  'HIGHEST_SCORE',
  'MOST_KILLS',
  'LONGEST_WIN_STREAK',
  'MOST_MVPS',
]

/** Postgres only — reads the records table the match pipeline writes. */
export const records: Command = {
  data: new SlashCommandBuilder()
    .setName('records')
    .setDescription("This server's hall of fame"),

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

    const held = await currentRecords(guildId)
    const byKey = new Map(held.map((record) => [record.key, record]))

    await interaction.editReply({
      embeds: [
        recordsEmbed({
          rows: ORDER.flatMap((key) => {
            const record = byKey.get(key)
            return record
              ? [
                  {
                    label: RECORD_LABELS[key],
                    gameName: record.gameName,
                    value: formatRecordValue(key, record.value),
                    setAt: record.setAt,
                  },
                ]
              : []
          }),
        }),
      ],
    })
  },
}
