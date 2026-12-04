import type { EmbedBuilder } from 'discord.js'

/**
 * Every automatic post. Squad reports show your team only — enemy players are
 * never named or displayed.
 */
export function squadReport(_data: unknown): EmbedBuilder {
  throw new Error('squadReport not implemented — M4')
}

export function fullSquadReport(_data: unknown): EmbedBuilder {
  throw new Error('fullSquadReport not implemented — M4')
}

export function highlightAlert(_data: unknown): EmbedBuilder {
  throw new Error('highlightAlert not implemented — M6')
}

export function sessionRecap(_data: unknown): EmbedBuilder {
  throw new Error('sessionRecap not implemented — M7')
}

export function weeklyAwardsEmbed(_data: unknown): EmbedBuilder {
  throw new Error('weeklyAwardsEmbed not implemented — M7')
}
