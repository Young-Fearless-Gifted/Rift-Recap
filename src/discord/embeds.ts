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

export interface SquadMemberView {
  readonly gameName: string
  readonly tagLine: string
  readonly champion: string
  readonly role: string | null
  readonly kills: number
  readonly deaths: number
  readonly assists: number
  readonly score: number
  readonly badge: BadgeKey | 'MVP' | null
  readonly isMvp: boolean
}

export interface SquadReportView {
  readonly queueId: number
  readonly win: boolean
  readonly durationS: number
  readonly isFullSquad: boolean
  readonly teamKills: number
  readonly teamDeaths: number
  readonly teamAssists: number
  readonly dragons: number
  readonly barons: number
  readonly towers: number
  readonly heralds: number
  readonly members: readonly SquadMemberView[]
  /** Caster call for the MVP, opening the report. */
  readonly mvpLine: string | null
  /** Caster call for the result, closing it. */
  readonly casterLine: string
}

const duration = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

const award = (member: SquadMemberView): string => {
  if (member.isMvp || member.badge === 'MVP') return `${MVP.emoji} ${MVP.label}`
  if (member.badge) return `${BADGES[member.badge].emoji} ${BADGES[member.badge].label}`
  return ''
}

/**
 * The squad report. Your team only — opposing players are never named or shown,
 * and every award on it is a positive one.
 */
export function squadReport(view: SquadReportView): EmbedBuilder {
  const queue = QUEUE_NAMES[view.queueId] ?? `Queue ${view.queueId}`
  const heading = view.isFullSquad ? '⚔️ FULL SQUAD' : '⚔️ SQUAD'

  const objectives = [
    `${view.teamKills}/${view.teamDeaths}/${view.teamAssists}`,
    view.dragons > 0 ? `${view.dragons} dragon${view.dragons === 1 ? '' : 's'}` : null,
    view.barons > 0 ? `${view.barons} baron${view.barons === 1 ? '' : 's'}` : null,
    view.heralds > 0 ? `${view.heralds} herald${view.heralds === 1 ? '' : 's'}` : null,
    view.towers > 0 ? `${view.towers} tower${view.towers === 1 ? '' : 's'}` : null,
  ]
    .filter((part) => part !== null)
    .join(' · ')

  // Highest score first; the squad's own order, never a ranking of players.
  const roster = [...view.members]
    .sort((a, b) => b.score - a.score)
    .map((member) => {
      const badge = award(member)
      return [
        `**${member.score.toFixed(1)}** · ${member.gameName}`,
        `${member.champion} ${member.kills}/${member.deaths}/${member.assists}`,
        badge,
      ]
        .filter((part) => part !== '')
        .join(' — ')
    })
    .join('\n')

  return new EmbedBuilder()
    .setTitle(`${heading} — ${queue} — ${view.win ? 'WIN' : 'LOSS'} (${duration(view.durationS)})`)
    .setDescription(
      [view.mvpLine, `Team: ${objectives}`, roster].filter((part) => part !== null).join('\n\n'),
    )
    .setColor(view.win ? 0x4ade80 : 0x94a3b8)
    .setFooter({ text: `“${view.casterLine}” · performance scores for this game` })
}
