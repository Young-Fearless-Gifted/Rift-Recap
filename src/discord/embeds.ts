import { EmbedBuilder } from 'discord.js'
import { BADGES, MVP, type BadgeKey } from '../matches/badges.ts'

export interface RateView {
  readonly gameName: string
  readonly tagLine: string
  readonly champion: string
  readonly role: string | null
  readonly win: boolean
  readonly kills: number
  readonly deaths: number
  readonly assists: number
  readonly score: number
  readonly badge: BadgeKey | 'MVP' | null
  readonly isMvp: boolean
  readonly killParticipation: number
  readonly damageShare: number
  readonly csPerMinute: number
  readonly visionPerMinute: number
  readonly startedAt: Date
  readonly queueId: number
}

const QUEUE_NAMES: Record<number, string> = {
  420: 'Ranked Solo/Duo',
  440: 'Ranked Flex',
}

const pct = (value: number): string => `${Math.round(value * 100)}%`

/** A performance score for one game — never described as a rating or rank. */
export function rateEmbed(view: RateView): EmbedBuilder {
  const award =
    view.badge === 'MVP' || view.isMvp
      ? `${MVP.emoji} ${MVP.label}`
      : view.badge
        ? `${BADGES[view.badge].emoji} ${BADGES[view.badge].label}`
        : null

  return new EmbedBuilder()
    .setTitle(`${view.gameName}#${view.tagLine} — ${view.score.toFixed(1)} / 10`)
    .setDescription(
      [
        `**${view.champion}**${view.role ? ` · ${view.role}` : ''} · ${view.kills}/${view.deaths}/${view.assists} · ${view.win ? 'Win' : 'Loss'}`,
        award ? `${award}` : null,
      ]
        .filter((line) => line !== null)
        .join('\n'),
    )
    .setColor(view.win ? 0x4ade80 : 0x94a3b8)
    .addFields(
      { name: 'Kill participation', value: pct(view.killParticipation), inline: true },
      { name: 'Damage share', value: pct(view.damageShare), inline: true },
      { name: 'CS / min', value: view.csPerMinute.toFixed(1), inline: true },
      { name: 'Vision / min', value: view.visionPerMinute.toFixed(2), inline: true },
    )
    .setFooter({
      text: `${QUEUE_NAMES[view.queueId] ?? `Queue ${view.queueId}`} · performance score for this game`,
    })
    .setTimestamp(view.startedAt)
}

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
