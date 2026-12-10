import { MessageFlags, SlashCommandBuilder } from 'discord.js'
import {
  CAREER_RECORDS,
  RECORD_LABELS,
  formatRecordValue,
  type RecordKey,
} from '../../features/alertRules.ts'
import { currentRecords } from '../../features/records.ts'
import { replyOptions } from '../poster.ts'
import { renderRecords } from '../render/index.ts'
import type { Command } from './index.ts'

/** A fixed order, so the hall of fame does not shuffle between calls. */
const ORDER: readonly RecordKey[] = [
  // Career totals first — they are the ones that say who has been here.
  'MOST_GAMES',
  'MOST_MVPS',
  'LONGEST_WIN_STREAK',
  // Then the best single games.
  'HIGHEST_SCORE',
  'MOST_KILLS',
  'MOST_ASSISTS',
  'MOST_DAMAGE',
  'HIGHEST_VISION',
  'BEST_CS_PER_MIN',
  'MOST_OBJECTIVES',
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

    const view = {
      rows: ORDER.flatMap((key) => {
        const record = byKey.get(key)
        return record
          ? [
              {
                label: RECORD_LABELS[key],
                gameName: record.gameName,
                // A single game is remembered by what it was played on.
                value:
                  formatRecordValue(key, record.value) +
                  (record.champion && !CAREER_RECORDS.includes(key)
                    ? ` on ${record.champion === 'MonkeyKing' ? 'Wukong' : record.champion}`
                    : ''),
                setAt: record.setAt,
              },
            ]
          : []
      }),
    }

    await interaction.editReply(replyOptions(await renderRecords(view)))
  },
}
