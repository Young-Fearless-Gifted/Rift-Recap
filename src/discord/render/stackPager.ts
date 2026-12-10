import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js'

const STACK_BUTTON_PATTERN = /^stack:(?:prev|next):(\d+)$/

/** Extract the requested 0-based lineup index from a `/stack` pager button id. */
export function parseStackPageButton(customId: string): number | null {
  const match = STACK_BUTTON_PATTERN.exec(customId)
  if (!match) return null
  return Number.parseInt(match[1]!, 10)
}

/**
 * Stateless Previous / counter / Next buttons for browsing five-player lineup
 * variants. Returns null when the server only has one recorded five-stack.
 */
export function stackPagerRow(
  page: number,
  totalLineups: number,
): ActionRowBuilder<ButtonBuilder> | null {
  if (totalLineups <= 1) return null

  const clamped = Math.max(0, Math.min(page, totalLineups - 1))
  const prevTarget = Math.max(0, clamped - 1)
  const nextTarget = Math.min(totalLineups - 1, clamped + 1)

  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`stack:prev:${prevTarget}`)
      .setLabel('Previous')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(clamped <= 0),
    new ButtonBuilder()
      .setCustomId(`stack:page:${clamped}`)
      .setLabel(`${clamped + 1} / ${totalLineups}`)
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(true),
    new ButtonBuilder()
      .setCustomId(`stack:next:${nextTarget}`)
      .setLabel('Next')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(clamped >= totalLineups - 1),
  )
}
