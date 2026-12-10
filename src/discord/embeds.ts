import { EmbedBuilder } from 'discord.js'
import { BADGES, MVP, type BadgeKey } from '../matches/badges.ts'
import { TRACKED_QUEUE_IDS } from '../matches/squad.ts'
import {
  codeBlock,
  duration,
  kda,
  kdaRatio,
  padLeft,
  padRight,
  queueName,
  resultColor,
  roleLabel,
  score as fmtScore,
} from './render/tokens.ts'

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
        `**${view.champion}**${roleLabel(view.role) ? ` · ${roleLabel(view.role)}` : ''} · ${view.kills}/${view.deaths}/${view.assists} · ${view.win ? 'Win' : 'Loss'}`,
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
      text: `${queueName(view.queueId)} · performance score for this game`,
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
  /** Optional, because the scoring tests build members without them. */
  readonly csPerMinute?: number
  readonly visionScore?: number
  /** Pre-rendered award text, so a renderer needs no badge table. */
  readonly badgeLabel?: string | null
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
  /**
   * Overrides the heading. Set by the caller so every renderer agrees, rather
   * than each one re-deriving THE FIVE / FULL SQUAD / SQUAD from the queue.
   */
  readonly heading?: string
  /** Champion portrait for the MVP. Resolved by the caller: embeds are sync. */
  readonly thumbnailUrl?: string | null
}

/** THE FIVE, FULL SQUAD or SQUAD — the one place that decision is made. */
export function squadHeading(isFullSquad: boolean, queueId: number): string {
  if (!isFullSquad) return '⚔️ SQUAD'
  // Ranked 5s is premade-only, so a five-stack there is the queue's entry
  // requirement rather than something the squad pulled off.
  return queueId === TRACKED_QUEUE_IDS.RANKED_5S ? '⚔️ THE FIVE' : '⚔️ FULL SQUAD'
}

const award = (member: SquadMemberView): string => {
  if (member.isMvp || member.badge === 'MVP') return `${MVP.emoji} ${MVP.label}`
  if (member.badge) return `${BADGES[member.badge].emoji} ${BADGES[member.badge].label}`
  return ''
}

/**
 * The squad report, as an embed.
 *
 * Laid out result-first, the way a stats site reads: the author line carries
 * the outcome, the title names what kind of game it was, and the scoreboard is
 * a fenced block so its columns actually line up — Discord renders embed text
 * in a proportional font, and a column of numbers in it never aligns.
 *
 * Your team only. Opposing players are never named or shown, and every award
 * on it is a positive one.
 */
export function squadReport(view: SquadReportView): EmbedBuilder {
  const heading = view.heading ?? squadHeading(view.isFullSquad, view.queueId)

  const objectives = [
    view.dragons > 0 ? `${view.dragons} dragon${view.dragons === 1 ? '' : 's'}` : null,
    view.barons > 0 ? `${view.barons} baron${view.barons === 1 ? '' : 's'}` : null,
    view.heralds > 0 ? `${view.heralds} herald${view.heralds === 1 ? '' : 's'}` : null,
    view.towers > 0 ? `${view.towers} tower${view.towers === 1 ? '' : 's'}` : null,
  ]
    .filter((part) => part !== null)
    .join(' · ')

  // Highest score first; the squad's own order, never a ranking of players.
  const roster = [...view.members].sort((a, b) => b.score - a.score)

  const table = codeBlock([
    padRight('PLAYER', 14) + padRight('CHAMPION', 13) + padRight('K/D/A', 8) + padLeft('SCORE', 5),
    ...roster.map(
      (member) =>
        padRight(member.gameName, 14) +
        padRight(member.champion, 13) +
        padRight(kda(member.kills, member.deaths, member.assists), 8) +
        padLeft(fmtScore(member.score), 5),
    ),
  ])

  const awards = roster
    .map((member) => {
      const label = award(member)
      return label === '' ? null : `${label} — ${member.gameName}`
    })
    .filter((line) => line !== null)

  const embed = new EmbedBuilder()
    .setAuthor({
      name: `${queueName(view.queueId)} · ${view.win ? 'WIN' : 'LOSS'} · ${duration(view.durationS)}`,
    })
    .setTitle(heading)
    .setColor(resultColor(view.win))
    .addFields(
      {
        name: 'Team',
        value: kda(view.teamKills, view.teamDeaths, view.teamAssists),
        inline: true,
      },
      {
        name: 'Team KDA',
        value: kdaRatio(view.teamKills, view.teamDeaths, view.teamAssists),
        inline: true,
      },
      { name: 'Objectives', value: objectives === '' ? '—' : objectives, inline: true },
      { name: 'Scoreboard', value: table, inline: false },
    )

  if (view.mvpLine) embed.setDescription(`*${view.mvpLine}*`)
  if (view.thumbnailUrl) embed.setThumbnail(view.thumbnailUrl)
  if (awards.length > 0) {
    embed.addFields({ name: 'Awards', value: awards.join('\n'), inline: false })
  }

  return embed.setFooter({
    text: `“${view.casterLine}” · performance scores for this game`,
  })
}

export interface DuoPairView {
  readonly nameA: string
  readonly nameB: string
  readonly games: number
  readonly wins: number
  readonly losses: number
  readonly avgScore: number
}

export interface DuoBoardView {
  /** Already filtered and ranked by the caller. */
  readonly pairs: readonly DuoPairView[]
  readonly crowned: DuoPairView | null
  readonly minGamesToCrown: number
  /** Caster call for the best duo, when there is one. */
  readonly casterLine: string | null
}

const record = (view: { wins: number; losses: number }): string =>
  `${view.wins}W ${view.losses}L`

const pairName = (view: DuoPairView): string => `${view.nameA} + ${view.nameB}`

/**
 * Duo synergy across the server.
 *
 * The best duo is named. Nothing here calls out a worst pair: the caller only
 * passes pairs at or above an even record, so the bottom of this list is never
 * a callout.
 */
export function duoBoardEmbed(view: DuoBoardView): EmbedBuilder {
  const rows = view.pairs
    .map(
      (pair) =>
        `**${pairName(pair)}** — ${record(pair)} · ${pair.avgScore.toFixed(1)} avg together`,
    )
    .join('\n')

  const body =
    view.pairs.length === 0
      ? 'No duos to show yet. Queue up together and your pairs land here.'
      : rows

  return new EmbedBuilder()
    .setTitle('🤝 Duo Synergy')
    .setDescription([view.casterLine, body].filter((part) => part !== null).join('\n\n'))
    .setColor(0x60a5fa)
    .setFooter({
      text: `A pair needs ${view.minGamesToCrown} games together to be crowned · performance scores, averaged over their games together`,
    })
}

export interface DuoDetailView extends DuoPairView {
  /** Their best shared game, by the two scores averaged. */
  readonly bestAvgScore: number | null
  /** Each one's most-played champion in their shared games, for the portraits. */
  readonly championA?: string | null
  readonly championB?: string | null
}

/** One pair's own record together — their shared stat, not a ranking. */
export function duoDetailEmbed(view: DuoDetailView): EmbedBuilder {
  return new EmbedBuilder()
    .setTitle(`🤝 ${pairName(view)}`)
    .setDescription(
      `**${record(view)}** together across ${view.games} game${view.games === 1 ? '' : 's'}.`,
    )
    .setColor(0x60a5fa)
    .addFields(
      { name: 'Average together', value: view.avgScore.toFixed(1), inline: true },
      ...(view.bestAvgScore === null
        ? []
        : [{ name: 'Best game together', value: view.bestAvgScore.toFixed(1), inline: true }]),
    )
    .setFooter({ text: 'Performance scores, averaged over their games together' })
}

export interface StackView {
  readonly games: number
  readonly wins: number
  readonly losses: number
  readonly avgScore: number
  readonly bestFive: {
    readonly names: readonly string[]
    readonly games: number
    readonly wins: number
    readonly losses: number
    readonly avgScore: number
    /** What each of them plays most as a five, lined up with `names`. */
    readonly champions: readonly (string | null)[]
    /** False when they are simply the most-played five, not the best. */
    readonly crowned: boolean
  } | null
  readonly minGamesToCrown: number
  /** Caster call for the lineup, crowned or not. */
  readonly casterLine: string | null

  /** What the stack has done together — never a per-player number. */
  readonly totals?: {
    readonly kills: number
    readonly deaths: number
    readonly assists: number
    readonly objectives: number
    readonly vision: number
    readonly hours: number
  }
  readonly bestRun?: number
  readonly bestNight?: { readonly avgScore: number; readonly win: boolean; readonly at: Date | null } | null
  /** Members with at least one Full Squad MVP, most first. */
  readonly mvps?: readonly { readonly gameName: string; readonly mvps: number }[]
}

/** The Full Squad picture: 5-stack record, average team score, Best Five. */
export function stackEmbed(view: StackView): EmbedBuilder {
  if (view.games === 0) {
    return new EmbedBuilder()
      .setTitle('🖐 Full Squad')
      .setDescription(
        'No Full Squad games yet. Once five linked players queue on the same team, the 5-stack record and the Best Five lineup show up here.',
      )
      .setColor(0x94a3b8)
      .setFooter({ text: 'Full Squad means all five players in the game are linked here' })
  }

  const bestFive = view.bestFive
    ? [
        `**Best Five** — ${view.bestFive.names.join(', ')}`,
        `${record(view.bestFive)} · ${view.bestFive.avgScore.toFixed(1)} avg across ${view.bestFive.games} game${view.bestFive.games === 1 ? '' : 's'}`,
      ].join('\n')
    : `No Best Five yet — a lineup needs ${view.minGamesToCrown} games together to be crowned.`

  return new EmbedBuilder()
    .setTitle('🖐 Full Squad')
    .setDescription([view.casterLine, bestFive].filter((part) => part !== null).join('\n\n'))
    .setColor(0x4ade80)
    .addFields(
      { name: '5-stack record', value: record(view), inline: true },
      { name: 'Games', value: String(view.games), inline: true },
      { name: 'Average team score', value: view.avgScore.toFixed(1), inline: true },
    )
    .setFooter({ text: 'Performance scores, averaged across every Full Squad game' })
}

export interface HighlightView {
  readonly emoji: string
  readonly heading: string
  readonly casterLine: string
  /** Short supporting facts, e.g. the champion and KDA. */
  readonly detail: string | null
  /** Accent for the container. Defaults to gold. */
  readonly accent?: number
  /** Drawn beside the text when the alert is about one champion. */
  readonly champion?: string | null
}

/** A single celebratory moment, posted on its own right after the game. */
export function highlightAlert(view: HighlightView): EmbedBuilder {
  return new EmbedBuilder()
    .setTitle(`${view.emoji} ${view.heading}`)
    .setDescription([view.casterLine, view.detail].filter((part) => part !== null).join('\n\n'))
    .setColor(0xfbbf24)
}

export interface RecordRowView {
  readonly label: string
  readonly gameName: string
  readonly value: string
  readonly setAt: Date
}

export interface RecordsView {
  readonly rows: readonly RecordRowView[]
}

/** The hall of fame. Bests only — there is no row here for a worst anything. */
export function recordsEmbed(view: RecordsView): EmbedBuilder {
  if (view.rows.length === 0) {
    return new EmbedBuilder()
      .setTitle('📜 Server Records')
      .setDescription('No records yet. They get set as tracked games come in.')
      .setColor(0x94a3b8)
  }

  return new EmbedBuilder()
    .setTitle('📜 Server Records')
    .setColor(0xf59e0b)
    .addFields(
      view.rows.map((row) => ({
        name: row.label,
        value: `**${row.value}** · ${row.gameName}`,
        inline: false,
      })),
    )
    .setFooter({ text: 'Current holders · performance scores are per game' })
}

/** Milestones are newest-first on the card, and capped so the field cannot overflow. */
const MILESTONE_DISPLAY_LIMIT = 6

export interface ProfileView {
  readonly gameName: string
  readonly tagLine: string
  readonly games: number
  readonly wins: number
  readonly losses: number
  readonly avgScore: number
  readonly mvps: number
  readonly signatureChamp: { readonly champion: string; readonly games: number; readonly avgScore: number } | null
  readonly signatureMinGames: number
  readonly badges: readonly { readonly label: string; readonly emoji: string; readonly count: number }[]
  readonly milestones: readonly string[]
  readonly ranks: readonly { readonly queue: string; readonly rank: string; readonly lp: number }[]
}

/** One player's own card. Nothing on it compares them to another player. */
export function profileEmbed(view: ProfileView): EmbedBuilder {
  const signature = view.signatureChamp
    ? `**${view.signatureChamp.champion}** — ${view.signatureChamp.avgScore.toFixed(1)} avg over ${view.signatureChamp.games} games`
    : `No signature champ yet — it needs ${view.signatureMinGames} games on one champion.`

  const badges =
    view.badges.length === 0
      ? 'No badges yet.'
      : view.badges.map((badge) => `${badge.emoji} ${badge.label} ×${badge.count}`).join('\n')

  const embed = new EmbedBuilder()
    .setTitle(`${view.gameName}#${view.tagLine}`)
    .setDescription(
      [
        `${view.games} tracked game${view.games === 1 ? '' : 's'} · ${view.wins}W ${view.losses}L`,
        `**Signature champ**\n${signature}`,
      ].join('\n\n'),
    )
    .setColor(0x818cf8)
    .addFields(
      { name: 'Average score', value: view.avgScore.toFixed(1), inline: true },
      { name: 'MVPs', value: String(view.mvps), inline: true },
    )

  if (view.ranks.length > 0) {
    embed.addFields({
      name: 'Rank',
      value: view.ranks.map((rank) => `${rank.queue}: ${rank.rank} · ${rank.lp} LP`).join('\n'),
      inline: false,
    })
  }

  embed.addFields({ name: 'Badges earned', value: badges, inline: false })

  if (view.milestones.length > 0) {
    // First win on a champion fires once per champion, so this list grows without
    // bound. Discord rejects a field over 1024 characters, so show the newest few.
    const newest = [...view.milestones].slice(-MILESTONE_DISPLAY_LIMIT).reverse()
    const hidden = view.milestones.length - newest.length

    embed.addFields({
      name: 'Milestones',
      value: [...newest, hidden > 0 ? `…and ${hidden} more` : null]
        .filter((line) => line !== null)
        .join('\n'),
      inline: false,
    })
  }

  return embed.setFooter({ text: 'Performance scores, averaged over tracked games' })
}

export interface SessionPlayerView {
  readonly gameName: string
  readonly games: number
  readonly wins: number
  readonly losses: number
  readonly avgScore: number
  readonly mvps: number
  readonly isCarry: boolean
}

export interface SessionRecapView {
  readonly games: number
  readonly startedAt: Date
  readonly endedAt: Date
  readonly players: readonly SessionPlayerView[]
  /** Caster call for Carry of the Night. */
  readonly carryLine: string | null
}

const clock = (date: Date): string =>
  date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

/**
 * The night's recap. Carry of the Night is named, the same way the MVP is;
 * everyone else's line is their own stats, not a placing.
 */
export function sessionRecap(view: SessionRecapView): EmbedBuilder {
  const roster = view.players
    .map((player) => {
      const carry = player.isCarry ? ' 🌙 Carry of the Night' : ''
      const mvps = player.mvps > 0 ? ` · ${player.mvps} MVP${player.mvps === 1 ? '' : 's'}` : ''
      return `**${player.avgScore.toFixed(1)}** · ${player.gameName} — ${player.games} game${player.games === 1 ? '' : 's'}, ${player.wins}W ${player.losses}L${mvps}${carry}`
    })
    .join('\n')

  return new EmbedBuilder()
    .setTitle(
      `🌙 Session Recap — ${view.games} game${view.games === 1 ? '' : 's'} (${clock(view.startedAt)}–${clock(view.endedAt)})`,
    )
    .setDescription([view.carryLine, roster].filter((part) => part !== null).join('\n\n'))
    .setColor(0xa78bfa)
    .setFooter({ text: 'Average performance score across the session' })
    .setTimestamp(view.endedAt)
}

export interface AwardRowView {
  readonly emoji: string
  readonly label: string
  readonly subject: string
  readonly value: string
}

export interface WeeklyAwardsView {
  readonly rows: readonly AwardRowView[]
  readonly casterLine: string
}

/**
 * The Sunday awards. Awards only: an award nobody earned this week is left out
 * rather than given to whoever did least badly.
 */
export function weeklyAwardsEmbed(view: WeeklyAwardsView): EmbedBuilder {
  if (view.rows.length === 0) {
    return new EmbedBuilder()
      .setTitle('🏅 Weekly Awards')
      .setDescription('A quiet week — no tracked games to hand out awards for.')
      .setColor(0x94a3b8)
  }

  return new EmbedBuilder()
    .setTitle('🏅 Weekly Awards')
    .setDescription(view.casterLine)
    .setColor(0xfacc15)
    .addFields(
      view.rows.map((row) => ({
        name: `${row.emoji} ${row.label}`,
        value: `**${row.subject}** — ${row.value}`,
        inline: false,
      })),
    )
    .setFooter({ text: 'Last 7 days · performance scores are per game' })
}

export interface SquadRowView {
  readonly gameName: string
  readonly games: number
  readonly wins: number
  readonly losses: number
  readonly avgScore: number
  readonly mvps: number
  /** Most-played champion, used as the row's portrait by the container. */
  readonly topChampion?: string | null
}

/**
 * The season table: every linked player, ordered by games played.
 *
 * Ordered by participation on purpose. `/leaderboard` is the server's one
 * ranked view, and a second table sorted by score would quietly become another.
 */
export function squadTableEmbed(view: { readonly rows: readonly SquadRowView[] }): EmbedBuilder {
  if (view.rows.length === 0) {
    return new EmbedBuilder()
      .setTitle('📋 Squad')
      .setDescription('Nobody has tracked games yet. Run `/link` and play a ranked game.')
      .setColor(0x94a3b8)
  }

  const rows = view.rows
    .map(
      (row) =>
        `**${row.gameName}** — ${row.games} game${row.games === 1 ? '' : 's'}, ${row.wins}W ${row.losses}L · ${row.avgScore.toFixed(1)} avg${row.mvps > 0 ? ` · ${row.mvps} MVP${row.mvps === 1 ? '' : 's'}` : ''}`,
    )
    .join('\n')

  return new EmbedBuilder()
    .setTitle('📋 Squad')
    .setDescription(rows)
    .setColor(0x38bdf8)
    .setFooter({ text: 'Tracked games this season · performance scores are per game' })
}

export interface LeaderboardRowView {
  readonly gameName: string
  readonly games: number
  readonly avgScore: number
}

export interface LeaderboardView {
  readonly rows: readonly LeaderboardRowView[]
  readonly minGames: number
}

const PLACE = ['🥇', '🥈', '🥉']

/**
 * Average performance score across tracked games, best first.
 *
 * Deliberately top-only: the list is capped by the caller and no last place is
 * marked, so this never becomes a worst-player table. The score is always
 * described as a performance score — never a rating, skill rating or rank.
 */
export function leaderboardEmbed(view: LeaderboardView): EmbedBuilder {
  if (view.rows.length === 0) {
    return new EmbedBuilder()
      .setTitle('⭐ Leaderboard')
      .setDescription(
        `Nobody has ${view.minGames} tracked games yet. Play a few more and this fills in.`,
      )
      .setColor(0x94a3b8)
  }

  const rows = view.rows
    .map(
      (row, index) =>
        `${PLACE[index] ?? '　'} **${row.avgScore.toFixed(1)}** · ${row.gameName} — ${row.games} games`,
    )
    .join('\n')

  return new EmbedBuilder()
    .setTitle('⭐ Leaderboard')
    .setDescription(rows)
    .setColor(0xfbbf24)
    .setFooter({
      text: `Average performance score, minimum ${view.minGames} tracked games`,
    })
}
