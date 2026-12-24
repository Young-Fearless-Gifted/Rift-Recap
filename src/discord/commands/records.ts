import { MessageFlags, SlashCommandBuilder } from 'discord.js'
import {
  CAREER_RECORDS,
  RECORD_LABELS,
  RECORD_ORDER,
  formatRecordValue,
} from '../../features/alertRules.ts'
import { currentRecords } from '../../features/records.ts'
import { pageOf, withBoardLink } from '../boardLink.ts'
import { replyOptions } from '../poster.ts'
import { renderRecords, withPicture } from '../render/index.ts'
import { recordsPicture } from '../render/pictures.ts'
import { championName } from '../render/tokens.ts'
import type { Command } from './index.ts'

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
      rows: RECORD_ORDER.flatMap((key) => {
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
                    ? ` on ${championName(record.champion)}`
                    : ''),
                setAt: record.setAt,
              },
            ]
          : []
      }),
    }

    const reply = await withPicture(recordsPicture(await pageOf(guildId), view), () => renderRecords(view))
    await interaction.editReply(replyOptions(await withBoardLink(guildId, 'records', reply)))
  },
}
