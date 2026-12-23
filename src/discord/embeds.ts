import { EmbedBuilder, escapeMarkdown } from 'discord.js'
import { BADGES, MVP, type BadgeKey } from '../matches/badges.ts'
import { RANKED_QUEUE_IDS } from '../matches/squad.ts'
import type { ScoreBreakdown } from '../matches/scoreLeague.ts'
import type { WeeklySquadLeader } from '../features/duoRules.ts'
import type { RoadToGold } from '../features/goldRules.ts'
import { MOMENTS, type MomentKey } from '../features/momentRules.ts'
import { AREA_LABELS, type Area, type PoolEntry } from '../features/profileRules.ts'
import {
  COLORS,
  SQUAD_LEADER_LABELS,
  codeBlock,
  discordTime,
  duration,
  gameContribution,
  kda,
  kdaRatio,
  padLeft,
  padRight,
  queueName,
  resultColor,
  roleLabel,
  score as fmtScore,
  squadLeaderValue,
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
  readonly scoring?: ScoreBreakdown
  readonly badge: BadgeKey | 'MVP' | null
  readonly isMvp: boolean
  readonly killParticipation: number
  readonly damageShare: number
  readonly csPerMinute: number
  readonly visionPerMinute: number
  readonly startedAt: Date
  readonly queueId: number
  /** Keystone, spells and items, already drawn (see `render/build.ts`). */
  readonly build?: string | null
  readonly opggUrl?: string
}

const pct = (value: number): string => `${Math.round(value * 100)}%`

export function rateStats(view: RateView): readonly [string, string] {
  const participation = `**${pct(view.killParticipation)}** kill participation`
  const damage = `**${pct(view.damageShare)}** of team damage`
  const farm = `**${view.csPerMinute.toFixed(1)}** CS/min`
  const vision = `**${view.visionPerMinute.toFixed(2)}** vision/min`
  return view.role === 'UTILITY'
    ? [`${participation} · ${vision}`, `${damage} · ${farm}`]
    : [`${damage} · ${participation}`, `${farm} · ${vision}`]
}

/** "Compared with 28 earlier Sona support games in this queue." */
function comparisonLine(
  games: number,
  game: { readonly champion: string; readonly role: string | null } | undefined,
): string {
  const role = game ? roleLabel(game.role)?.toLowerCase() : undefined
  const subject = game ? [game.champion === 'MonkeyKing' ? 'Wukong' : game.champion, role].filter(Boolean).join(' ') : ''
  return `Compared with ${games} earlier ${subject ? `${subject} ` : ''}games in this queue.`
}

export function rateScoringLines(
  scoring: ScoreBreakdown | undefined,
  game?: { readonly champion: string; readonly role: string | null },
): string[] {
  if (!scoring) return []
  const format = (label: string, value: number | undefined): string =>
    value === undefined ? '' : `${label} **${fmtScore(value * 10)}**`
  const contributions = [
    format('Combat', scoring.combat),
    format('Economy', scoring.economy),
    format('Vision', scoring.vision),
    format('Objectives', scoring.objectives),
    format('Utility', scoring.utility),
  ].filter(Boolean).join(' · ')
  const pace = [
    format('Early', scoring.phases?.early),
    format('Mid', scoring.phases?.mid),
    format('Late', scoring.phases?.late),
  ].filter(Boolean).join(' · ')
  return [
    `**Match breakdown**\n${contributions}`,
    pace ? `**Gold & XP pace**\n${pace}` : '',
    scoring.championSampleSize ? `-# ${comparisonLine(scoring.championSampleSize, game)}` : '',
  ].filter(Boolean)
}

/** A performance score for one game. */
export function rateEmbed(view: RateView): EmbedBuilder {
  const award =
    view.badge === 'MVP' || view.isMvp
      ? `${MVP.emoji} ${MVP.label}`
      : view.badge
        ? `${BADGES[view.badge].emoji} ${BADGES[view.badge].label}`
        : null
  const role = roleLabel(view.role)

  return new EmbedBuilder()
    .setTitle(`🎮 Last Game — ${view.gameName}#${view.tagLine}`)
    .setDescription([
      `${queueName(view.queueId)} · ${view.win ? 'WIN' : 'LOSS'} · ${discordTime(view.startedAt, 'R')}`,
      `**${view.champion}**${role ? ` · ${role}` : ''} · ${kda(view.kills, view.deaths, view.assists)}`,
      `**${fmtScore(view.score)}/10** performance score${award ? ` · ${award}` : ''}`,
      ...rateStats(view),
      ...(view.build ? [view.build] : []),
      ...rateScoringLines(view.scoring, view),
    ].join('\n'))
    .setColor(resultColor(view.win))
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
  /** A short recap of the MVP’s game. */
  readonly mvpLine: string | null
  /**
   * Overrides the heading. Set by the caller so every renderer agrees, rather
   * than each one re-deriving THE FIVE / FIVE-STACK / SQUAD from the queue.
   */
  readonly heading?: string
  /** Champion portrait for the MVP. Resolved by the caller: embeds are sync. */
  readonly thumbnailUrl?: string | null
}

/** THE FIVE, FIVE-STACK or SQUAD — the one place that decision is made. */
export function squadHeading(isFullSquad: boolean, queueId: number): string {
  if (!isFullSquad) return '⚔️ SQUAD'
  // Ranked 5s is premade-only, so a five-stack there is the queue's entry
  // requirement rather than something the squad pulled off.
  return queueId === RANKED_QUEUE_IDS.RANKED_5S ? '⚔️ THE FIVE' : '⚔️ FIVE-STACK'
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

  const objectives = objectivesLine(view) ?? ''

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
    text: 'Performance scores for this game',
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

  const crown = view.crowned
    ? `👑 **${pairName(view.crowned)}** · ${record(view.crowned)} · ${view.crowned.avgScore.toFixed(1)} avg together`
    : ''
  const body = [crown, rows].filter(Boolean).join('\n\n')

  return new EmbedBuilder()
    .setTitle('🤝 Duos')
    .setDescription(body || 'No duos to show yet. Queue up together and your pairs land here.')
    .setColor(0x60a5fa)
    .setFooter({
      text: `Crown requires ${view.minGamesToCrown} games together and at least 50% wins · performance scores are per game`,
    })
}

export interface DuoDetailView extends DuoPairView {
  readonly bestGame: {
    readonly queueId: number
    readonly startedAt: Date
    readonly avgScore: number
    readonly championA?: string
    readonly championB?: string
  } | null
}

export function duoBestGameLines(game: NonNullable<DuoDetailView['bestGame']>): string[] {
  const champions = [game.championA, game.championB].filter(Boolean).join(' + ')
  return [
    `${queueName(game.queueId)} · ${discordTime(game.startedAt, 'd')}${champions ? ` · ${champions}` : ''}`,
    `**Best game** · ${fmtScore(game.avgScore)} average performance score`,
  ]
}

/** The pair's average over every game together, labelled apart from the best game. */
export const duoAllGamesLine = (view: DuoPairView): string =>
  `**All games** · ${fmtScore(view.avgScore)} average performance score`

export function duoDetailEmbed(view: DuoDetailView): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setTitle(`🤝 ${pairName(view)}`)
    .setDescription(`${view.games} ranked game${view.games === 1 ? '' : 's'} on the same team · ${record(view)}`)
    .setColor(0x60a5fa)

  if (view.bestGame) {
    embed.addFields({ name: 'Best game together', value: duoBestGameLines(view.bestGame).join('\n') })
  }

  return embed.addFields({ name: 'All games', value: duoAllGamesLine(view) })
}

export interface LineupPortrait {
  readonly gameName: string
  readonly champion: string
  readonly role: string | null
  readonly isMvp?: boolean
}

export function lineupPlayerLine(player: LineupPortrait): string {
  const champion = player.champion === 'MonkeyKing' ? 'Wukong' : player.champion
  return `${roleLabel(player.role) ?? 'Role unavailable'} · ${player.gameName} on ${champion}${player.isMvp ? ' (MVP)' : ''}`
}

export interface StackObjectives {
  readonly kills?: number
  readonly dragons: number
  readonly barons: number
  readonly heralds: number
  readonly towers: number
}

interface FeaturedStackGame {
  readonly win: boolean
  readonly avgScore: number
  readonly startedAt?: Date
  readonly durationS?: number
  readonly queueId?: number
  readonly mvpName?: string
  readonly objectives?: StackObjectives
  readonly players: readonly LineupPortrait[]
}

export const featuredStackGameTitle = (game: FeaturedStackGame): string =>
  game.win ? 'Best Game Together' : 'Latest Game With This Lineup'

export function featuredStackGameDetails(game: FeaturedStackGame): string {
  return [
    game.queueId === undefined ? null : queueName(game.queueId),
    game.startedAt ? discordTime(game.startedAt, 'd') : null,
    game.durationS ? duration(game.durationS) : null,
    `${fmtScore(game.avgScore)}/10 avg. performance score`,
    game.mvpName ? `👑 MVP · ${game.mvpName}` : null,
  ].filter(Boolean).join(' · ')
}

/** Team kills and objectives in words. Shared by the squad report and `/stack`. */
export function objectivesLine(objectives?: StackObjectives): string | null {
  if (!objectives) return null
  const parts = [
    objectives.kills && objectives.kills > 0
      ? `**${objectives.kills}** kill${objectives.kills === 1 ? '' : 's'}`
      : null,
    objectives.dragons > 0 ? `**${objectives.dragons}** dragon${objectives.dragons === 1 ? '' : 's'}` : null,
    objectives.barons > 0 ? `**${objectives.barons}** Baron${objectives.barons === 1 ? '' : 's'}` : null,
    objectives.heralds > 0 ? `**${objectives.heralds}** Herald${objectives.heralds === 1 ? '' : 's'}` : null,
    objectives.towers > 0 ? `**${objectives.towers}** tower${objectives.towers === 1 ? '' : 's'}` : null,
  ].filter((part): part is string => part !== null)
  return parts.length > 0 ? parts.join(' · ') : null
}

export function stackDurationLabel(hours?: number): string | null {
  if (hours === undefined || hours <= 0) return null
  if (hours >= 1) {
    const formatted = hours.toFixed(1)
    return `${formatted} hour${formatted === '1.0' ? '' : 's'}`
  }
  return `${Math.max(1, Math.round(hours * 60))} min`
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
    readonly hours?: number
    readonly bestRun?: number
    readonly lastPlayedAt?: Date
    readonly milestones?: {
      readonly earned: readonly string[]
      readonly next: string | null
    }
    readonly featuredGame?: FeaturedStackGame
    /** False when they are not the crowned Best Five. */
    readonly crowned: boolean
    /** True when this lineup has the most games together (even if another is crowned). */
    readonly isMostPlayed?: boolean
  } | null
  readonly minGamesToCrown: number
  /** 0-based index into the server's five-player lineup variants. */
  readonly page?: number
  readonly totalLineups?: number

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
  /** Members with at least one Five-Stack MVP, most first. */
  readonly mvps?: readonly { readonly gameName: string; readonly mvps: number }[]
}

export function lineupHeading(
  crowned: boolean,
  page = 0,
  totalLineups = 1,
  isMostPlayed = false,
): string {
  if (crowned) return 'Best Five'
  if (page === 0 || isMostPlayed) return 'Most-Played Lineup'
  return totalLineups > 1 ? `Lineup ${page + 1} of ${totalLineups}` : 'Five-Stack Lineup'
}

export function stackFooterLine(
  view: Pick<StackView, 'games' | 'wins' | 'losses' | 'totals'>,
): string {
  const durationText = stackDurationLabel(view.totals?.hours)
  return [
    '**All five-stack games**',
    `${view.games} game${view.games === 1 ? '' : 's'}`,
    record(view),
    durationText,
  ].filter(Boolean).join(' · ')
}

/** The Five-Stack picture: featured five-player lineup, best game, milestones and server totals. */
export function stackEmbed(view: StackView): EmbedBuilder {
  if (view.games === 0) {
    return new EmbedBuilder()
      .setTitle('🖐 Five-Stack')
      .setDescription(
        'No five-stack games yet. Queue with five linked players to start tracking this lineup.',
      )
      .setColor(0x94a3b8)
      .setFooter({ text: 'Five-Stack means all five players in the game are linked here' })
  }

  const page = view.page ?? 0
  const totalLineups = view.totalLineups ?? (view.bestFive ? 1 : 0)
  const heading = view.bestFive
    ? lineupHeading(view.bestFive.crowned, page, totalLineups, view.bestFive.isMostPlayed)
    : null
  const lineupDuration = stackDurationLabel(view.bestFive?.hours)

  const bestFive = view.bestFive && heading
    ? [
        `**${heading}** — ${view.bestFive.names.join(', ')}`,
        [
          `${view.bestFive.games} game${view.bestFive.games === 1 ? '' : 's'} together`,
          record(view.bestFive),
          lineupDuration,
          view.bestFive.lastPlayedAt ? `Last played ${discordTime(view.bestFive.lastPlayedAt, 'd')}` : null,
        ].filter(Boolean).join(' · '),
      ].join('\n')
    : `No Best Five yet — a lineup needs ${view.minGamesToCrown} games together to be crowned.`

  const serverDuration = stackDurationLabel(view.totals?.hours)
  const footerText = [
    'All five-stack games',
    `${view.games} game${view.games === 1 ? '' : 's'}`,
    record(view),
    serverDuration,
  ].filter(Boolean).join(' · ')

  const embed = new EmbedBuilder()
    .setTitle('🖐 Five-Stack')
    .setDescription(bestFive)
    .setColor(0x4ade80)
    .setFooter({ text: footerText })

  const game = view.bestFive?.featuredGame
  if (game) {
    const objectives = objectivesLine(game.objectives)
    embed.addFields({
      name: featuredStackGameTitle(game),
      value: [
        featuredStackGameDetails(game),
        ...game.players.map(lineupPlayerLine),
        objectives,
      ].filter(Boolean).join('\n'),
    })
  }

  const milestones = view.bestFive?.milestones
  if (milestones && (milestones.earned.length > 0 || milestones.next)) {
    embed.addFields({
      name: 'Stack Milestones',
      value: [
        milestones.earned.length > 0 ? milestones.earned.map((item) => `🏅 ${item}`).join(' · ') : null,
        milestones.next ? `Next milestone · ${milestones.next}` : null,
      ].filter(Boolean).join('\n'),
    })
  }

  return embed
}

export interface HighlightView {
  readonly emoji: string
  readonly heading: string
  /** The player and the fact that earned the alert. */
  readonly detail: string
  /** Accent for the container. Defaults to gold. */
  readonly accent?: number
  /** Drawn beside the text when the alert is about one champion. */
  readonly champion?: string | null
}

/** A single celebratory moment, posted on its own right after the game. */
export function highlightAlert(view: HighlightView): EmbedBuilder {
  return new EmbedBuilder()
    .setTitle([view.emoji, view.heading].filter(Boolean).join(' '))
    .setDescription(view.detail)
    .setColor(view.accent ?? 0xfbbf24)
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
        value: `**${row.value}** · ${row.gameName} · set ${discordTime(row.setAt, 'd')}`,
        inline: false,
      })),
    )
    .setFooter({ text: 'Current holders · performance scores are per game' })
}

/** What `/card` offers and what is chosen now. */
export interface CardEditorView {
  readonly gameName: string
  readonly tagLine: string
  readonly title: MomentKey | null
  readonly champion: string | null
  readonly quote: string | null
  readonly titles: readonly MomentKey[]
  readonly champions: readonly string[]
}

/** A moment card on its way to the channel. */
export interface MomentView {
  readonly gameName: string
  readonly champion: string
  readonly kind: MomentKey
  /** "8 solo kills" */
  readonly line: string
  readonly number: number
  /** Which one of this kind it is for them: 2 on a second Thief. */
  readonly times: number
  readonly kills: number
  readonly deaths: number
  readonly assists: number
  readonly queueId: number
  /** Where the site draws the card. Null when it cannot, and the words go on their own. */
  readonly pictureUrl: string | null
}

const ORDINALS = new Intl.PluralRules('en', { type: 'ordinal' })
const ORDINAL_ENDINGS: Partial<Record<Intl.LDMLPluralRule, string>> = { one: 'st', two: 'nd', few: 'rd' }
const ordinal = (n: number): string => `${n}${ORDINAL_ENDINGS[ORDINALS.select(n)] ?? 'th'}`

/** The card in words, for the picture's description and for when there is no picture. */
export function momentAlert(view: MomentView): HighlightView {
  const { title, color } = MOMENTS[view.kind]
  const champion = view.champion === 'MonkeyKing' ? 'Wukong' : view.champion
  return {
    emoji: '',
    heading: title.toUpperCase(),
    detail:
      `**${view.gameName}** · ${view.line}\n` +
      `${champion} · **${kda(view.kills, view.deaths, view.assists)}** · ${queueName(view.queueId)}\n` +
      `-# Card No. ${view.number}${view.times > 1 ? ` · their ${ordinal(view.times)} ${title}` : ''}`,
    accent: Number.parseInt(color.slice(1), 16),
    champion: view.champion,
  }
}

export interface DonnieView {
  readonly gameName: string
  readonly tagLine: string
  /** Null until a Solo/Duo rank has been seen. */
  readonly road: RoadToGold | null
  /** Solo/Duo wins in a row right now. */
  readonly winStreak: number
  /** Newest first. */
  readonly games: readonly {
    readonly champion: string
    /** The champion's name, with its small icon when there is one. */
    readonly championTag: string
    readonly win: boolean
    readonly kills: number
    readonly deaths: number
    readonly assists: number
    readonly score: number
    readonly startedAt: Date
  }[]
}

export const DONNIE_TITLE = 'DONNIE’S ROAD TO GOLD'

/** His own words, spelled his way. Each one heads a part of the card, so no emoji has to. */
export const DONNIE_QUOTES = {
  intro: 'ego. aura. domian',
  best: 'its called impact',
  games: 'flow.',
} as const

const BAR_STEPS = 12

/** How close he is, in caster terms. It says where he stands, never what happens next. */
function donnieStage(toGo: number): string {
  if (toGo === 0) return '**HE DID IT**'
  if (toGo <= 20) return '**MATCH POINT**'
  if (toGo <= 50) return '**THE FINAL STRETCH**'
  if (toGo <= 100) return '**ONE DIVISION LEFT**'
  return '**THE CLIMB IS ON**'
}

/** The big number, and the rank behind it. */
export function donnieRoadLines(road: RoadToGold | null): string[] {
  if (!road) return ['No Solo/Duo rank yet. It shows up here after his next ranked game.']
  return [
    donnieStage(road.toGo),
    road.toGo === 0 ? '# DONNIE IS GOLD' : `# ${road.toGo} LP TO GOLD`,
    `**${road.rank}** · ${road.lp} LP`,
  ]
}

/** Silver on the left, Gold on the right, and how much of it is behind him. */
export function donnieBarLines(road: RoadToGold | null): string[] {
  if (!road) return []
  // Rounded down, so the bar is only ever full when he is there.
  const filled = Math.floor(road.progress * BAR_STEPS)
  return [
    `Silver ${'▰'.repeat(filled)}${'▱'.repeat(BAR_STEPS - filled)} Gold`,
    ...(road.climbed
      ? [`**+${road.climbed.lp} LP** since ${discordTime(road.climbed.since, 'd')}`]
      : []),
  ]
}

/** The best of the games shown. */
export function donnieBestLines(games: DonnieView['games']): string[] {
  const best = [...games].sort((a, b) => b.score - a.score)[0]
  if (!best) return []
  return [
    `### “${DONNIE_QUOTES.best}”`,
    `${best.championTag} · **${kda(best.kills, best.deaths, best.assists)}** · ` +
      `**${fmtScore(best.score)}/10** performance score`,
  ]
}

export function donnieGameLines({ games, winStreak }: Pick<DonnieView, 'games' | 'winStreak'>): string[] {
  if (games.length === 0) return ['No Solo/Duo games yet.']

  const wins = games.filter((game) => game.win).length
  const form = [
    wins > 0 ? `**${wins} win${wins === 1 ? '' : 's'}** in his last ${games.length}` : null,
    winStreak >= 2 ? `**${winStreak} in a row**` : null,
  ].filter((part) => part !== null)

  return [
    `### “${DONNIE_QUOTES.games}”`,
    ...(form.length > 0 ? [form.join(' · ')] : []),
    ...games.map(
      (game) =>
        `**${game.win ? 'W' : 'L'}** · ${game.championTag} · ` +
        `${kda(game.kills, game.deaths, game.assists)} · ${discordTime(game.startedAt, 'R')}`,
    ),
  ]
}

export function donnieEmbed(view: DonnieView): EmbedBuilder {
  return new EmbedBuilder()
    .setTitle(DONNIE_TITLE)
    .setColor(COLORS.gold)
    .setDescription(
      [
        `> *“${DONNIE_QUOTES.intro}”*`,
        ...donnieRoadLines(view.road),
        ...donnieBarLines(view.road),
        ...donnieBestLines(view.games),
        ...donnieGameLines(view),
      ].join('\n'),
    )
    .setFooter({ text: `${view.gameName}#${view.tagLine} · Ranked Solo/Duo` })
}

/** Milestones are newest-first on the card, and capped so the field cannot overflow. */
const MILESTONE_DISPLAY_LIMIT = 6

export interface ProfileView {
  readonly gameName: string
  readonly tagLine: string
  /** What they chose with `/card`: a title they earned, and their own words. */
  readonly title?: string | null
  readonly quote?: string | null
  readonly games: number
  readonly wins: number
  readonly losses: number
  readonly avgScore: number
  readonly mvps: number
  readonly signatureChamp: { readonly champion: string; readonly games: number; readonly avgScore: number } | null
  readonly signatureMinGames: number
  readonly badges: readonly { readonly label: string; readonly emoji: string; readonly count: number }[]
  readonly milestones: readonly string[]
  readonly ranks: readonly {
    readonly queue: string
    readonly rank: string
    readonly lp: number
    /** Their highest rank in this queue since linking, when above today's. */
    readonly peak?: string
  }[]
  /** Most-played champions, most first. */
  readonly champions?: readonly PoolEntry[]
  /** The role they play most, in Riot's words (UTILITY). */
  readonly mainRole?: string | null
  /**
   * Small champion icons beside the signature: the next two most played, or
   * with no signature yet, the three most played. Already drawn.
   */
  readonly alsoPlays?: readonly string[]
  /** Their strongest scoring categories over recent games. */
  readonly strengths?: readonly { readonly area: Area; readonly value: number }[]
  readonly strengthGames?: number
  readonly opggUrl?: string
}

const championLabel = (champion: string): string => (champion === 'MonkeyKing' ? 'Wukong' : champion)

export function profilePoolLines(view: ProfileView): string[] {
  return (view.champions ?? []).map(
    (entry) =>
      `**${championLabel(entry.champion)}** · ${entry.games} game${entry.games === 1 ? '' : 's'} · ` +
      `${entry.wins}W ${entry.losses}L · ${kdaRatio(entry.kills, entry.deaths, entry.assists)} KDA · ` +
      `${fmtScore(entry.avgScore)} avg`,
  )
}

export function profileStrengthLine(view: ProfileView): string | null {
  if (!view.strengths || view.strengths.length === 0) return null
  return view.strengths
    .map((strength) => `${AREA_LABELS[strength.area]} **${fmtScore(strength.value)}**`)
    .join(' · ')
}

export const profileRankLine = (rank: ProfileView['ranks'][number]): string =>
  `${rank.queue} — **${rank.rank}** · ${rank.lp} LP${rank.peak ? ` · peak ${rank.peak}` : ''}`

/** One player's own card. Nothing on it compares them to another player. */
export function signatureChampLine(view: ProfileView): string {
  const champ = view.signatureChamp
  return champ
    ? `**${champ.champion}** · ${fmtScore(champ.avgScore)} avg. performance score across ${champ.games} games`
    : `Play ${view.signatureMinGames} games on one champion to unlock a signature champ.`
}

/** "Also plays <icon> Hecarim · <icon> Rell", or null with nothing to show. */
export function alsoPlaysLine(view: ProfileView): string | null {
  if (!view.alsoPlays || view.alsoPlays.length === 0) return null
  return `${view.signatureChamp ? 'Also plays' : 'Most played'} ${view.alsoPlays.join(' · ')}`
}

export function profileBadgeLines(view: ProfileView): string[] {
  return [...view.badges]
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
    .map((badge) => `${badge.emoji} ${badge.label} ×${badge.count}`)
}

/** Their chosen title and quote, under the name on `/profile`. */
export function profileStyleLines(view: ProfileView): string[] {
  return [
    ...(view.title ? [`**${view.title}**`] : []),
    ...(view.quote ? [`> *“${escapeMarkdown(view.quote)}”*`] : []),
  ]
}

export function profileEmbed(view: ProfileView): EmbedBuilder {

  const badges =
    view.badges.length === 0
      ? 'No badges yet.'
      : profileBadgeLines(view).join('\n')

  const embed = new EmbedBuilder()
    .setTitle(`${view.gameName}#${view.tagLine}`)
    .setDescription(
      [
        ...profileStyleLines(view),
        `${view.games} tracked game${view.games === 1 ? '' : 's'} · ${view.wins}W ${view.losses}L` +
          (roleLabel(view.mainRole) ? ` · Main role ${roleLabel(view.mainRole)}` : ''),
        `**Signature champ**\n${signatureChampLine(view)}` +
          (alsoPlaysLine(view) ? `\n${alsoPlaysLine(view)}` : ''),
      ].join('\n\n'),
    )
    .setColor(0x818cf8)
    .addFields(
      { name: 'Average performance score', value: view.avgScore.toFixed(1), inline: true },
      { name: 'MVPs', value: String(view.mvps), inline: true },
    )

  if (view.ranks.length > 0) {
    embed.addFields({
      name: 'Rank',
      value: view.ranks.map(profileRankLine).join('\n'),
      inline: false,
    })
  }

  const pool = profilePoolLines(view)
  if (pool.length > 0) embed.addFields({ name: 'Champion pool', value: pool.join('\n'), inline: false })

  const strengths = profileStrengthLine(view)
  if (strengths) {
    embed.addFields({
      name: `Strongest areas · last ${view.strengthGames ?? view.games} games`,
      value: strengths,
      inline: false,
    })
  }

  embed.addFields({ name: 'Most-earned badges', value: badges, inline: false })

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
  readonly avgScore: number
  readonly mvps: number
  readonly isCarry: boolean
  /** What they played this session, most-played first. */
  readonly champions?: readonly string[]
}

/** A posted squad report from this session, to link back to. */
export interface SessionGameLink {
  readonly number: number
  readonly url: string
}

/** "Reports · Game 1 · Game 2", each a link to that game's squad report. */
export function sessionLinksLine(links: readonly SessionGameLink[] | undefined): string | null {
  if (!links || links.length === 0) return null
  return `Reports · ${links.map((link) => `[Game ${link.number}](${link.url})`).join(' · ')}`
}

export interface SessionRecapView {
  readonly games: number
  readonly wins: number
  readonly startedAt: Date
  readonly endedAt: Date
  readonly players: readonly SessionPlayerView[]
  readonly highlight: string | null
  readonly gameLinks?: readonly SessionGameLink[]
}

export function sessionRecapHeading(view: SessionRecapView): string {
  return `🌙 Session Recap · ${view.games} game${view.games === 1 ? '' : 's'} · ${view.wins} win${view.wins === 1 ? '' : 's'}`
}

export function sessionRecapTime(view: SessionRecapView): string {
  return `${discordTime(view.startedAt, 'f')} – ${discordTime(view.endedAt, 't')}`
}

export function sessionPlayerLine(player: SessionPlayerView): string {
  const carry = player.isCarry ? ' · 🌙 **Carry of the Night**' : ''
  const mvps = player.mvps > 0 ? ` · ${player.mvps} MVP${player.mvps === 1 ? '' : 's'}` : ''
  const champions = player.champions && player.champions.length > 0
    ? ` · ${player.champions.map((name) => (name === 'MonkeyKing' ? 'Wukong' : name)).join(', ')}`
    : ''
  return `**${player.gameName}**${carry}\n` +
    `-# ${player.games} game${player.games === 1 ? '' : 's'} · ${fmtScore(player.avgScore)} avg. performance score${mvps}${champions}`
}

export function sessionRecap(view: SessionRecapView): EmbedBuilder {
  return new EmbedBuilder()
    .setTitle(sessionRecapHeading(view))
    .setDescription([
      sessionRecapTime(view),
      sessionLinksLine(view.gameLinks),
      view.highlight,
      ...view.players.map(sessionPlayerLine),
    ].filter(Boolean).join('\n\n'))
    .setColor(0xa78bfa)
}

export interface AwardRowView {
  readonly emoji: string
  readonly label: string
  readonly subject: string
  readonly value: string
  readonly champion?: string
}

export interface WeeklyAwardsView {
  readonly rows: readonly AwardRowView[]
  /** The week the awards cover. Optional so a preview can leave it out. */
  readonly since?: Date
  readonly until?: Date
}

/** "12/3/2026 – 12/10/2026" in each reader's own locale, or "Last 7 days". */
export function awardsWindow(view: WeeklyAwardsView): string {
  return view.since && view.until
    ? `${discordTime(view.since, 'd')} – ${discordTime(view.until, 'd')}`
    : 'Last 7 days'
}

/**
 * The Sunday awards. Awards only: an award nobody earned this week is left out
 * rather than given to whoever did least badly.
 */
export function weeklyAwardsEmbed(view: WeeklyAwardsView, thumbnailUrl?: string): EmbedBuilder {
  if (view.rows.length === 0) {
    return new EmbedBuilder()
      .setTitle('🏅 Weekly Awards')
      .setDescription('No weekly awards yet.')
      .setColor(0x94a3b8)
  }

  const embed = new EmbedBuilder()
    .setTitle('🏅 Weekly Awards')
    .setColor(0xfacc15)
    .addFields(
      view.rows.map((row) => ({
        name: `${row.emoji} ${row.label}`,
        value: `**${row.subject}** — ${row.value}`,
        inline: false,
      })),
    )
    .setDescription(awardsWindow(view))
    .setFooter({ text: 'Performance scores are per game' })

  return thumbnailUrl ? embed.setThumbnail(thumbnailUrl) : embed
}

export interface SquadRowView {
  readonly gameName: string
  readonly games: number
  readonly wins: number
  readonly losses: number
  readonly mvps: number
  readonly topChampion?: string | null
  readonly mainRole?: string | null
  /** Current Ranked Solo/Duo rank, e.g. "Platinum II". */
  readonly soloRank?: string | null
  /** Second and third most-played, already drawn as small icons with names. */
  readonly alsoPlayed?: readonly string[]
}

/** "6 linked players · ranked games since linking". */
export const squadSubtitle = (players: number): string =>
  `${players} linked player${players === 1 ? '' : 's'} · ranked games since linking`

export function squadRowLines(row: SquadRowView): string[] {
  const mvps = row.mvps > 0 ? ` · ${row.mvps} MVP${row.mvps === 1 ? '' : 's'}` : ''
  return [
    `**${row.gameName}** · ${row.games} game${row.games === 1 ? '' : 's'}${mvps}`,
    `-# ${[
      `${row.wins}W ${row.losses}L`,
      roleLabel(row.mainRole),
      row.soloRank ? `Solo ${row.soloRank}` : null,
    ].filter(Boolean).join(' · ')}`,
    ...(row.topChampion
      ? [`-# ${[
          `Most played ${row.topChampion === 'MonkeyKing' ? 'Wukong' : row.topChampion}`,
          ...(row.alsoPlayed ?? []),
        ].join(' · ')}`]
      : []),
  ]
}

export function squadTableEmbed(view: { readonly rows: readonly SquadRowView[] }): EmbedBuilder {
  return new EmbedBuilder()
    .setTitle('📋 Squad')
    .setDescription(view.rows.length > 0
      ? view.rows.map((row) => squadRowLines(row).join('\n')).join('\n\n')
      : 'Nobody has tracked games yet. Run `/link` and play a ranked game.')
    .setColor(0x38bdf8)
    .setFooter({ text: squadSubtitle(view.rows.length) })
}

export interface LeaderboardView {
  readonly rows: readonly (Omit<WeeklySquadLeader, 'puuid'> & { readonly gameName: string })[]
}

export const LEADERBOARD_TITLE = '🏆 Weekly Stat Leaders'
export const LEADERBOARD_SCOPE = 'Last 7 days · ranked games played together'
const LEADERBOARD_EMPTY = 'No stat leaders yet. Queue on the same team with another linked player.'

export function leaderboardLines(view: LeaderboardView): string[] {
  if (view.rows.length === 0) return [LEADERBOARD_EMPTY]

  return view.rows.map(({ stat, gameName, value, match, champion }) => {
    const result = squadLeaderValue(stat, value)
    const matchDetails = match ? [
      match.queueId === undefined ? '' : queueName(match.queueId),
      match.startedAt ? discordTime(match.startedAt, 'd') : '',
    ].filter(Boolean).join(' · ') : ''

    return [
      `**${SQUAD_LEADER_LABELS[stat]}**`,
      `**${gameName}** · ${result}` +
        (match ? ` on ${match.champion}` : champion ? `, most on ${champion}` : ''),
      matchDetails ? `-# ${matchDetails}` : '',
    ].filter(Boolean).join('\n')
  })
}

export function leaderboardEmbed(view: LeaderboardView): EmbedBuilder {
  return new EmbedBuilder()
    .setTitle(LEADERBOARD_TITLE)
    .setDescription(leaderboardLines(view).join('\n\n'))
    .setColor(0xfbbf24)
    .setFooter({ text: LEADERBOARD_SCOPE })
}

export type SpotlightView = ({
  readonly gameName: string
  readonly champion: string
  readonly queueId: number
  readonly startedAt: Date
  readonly score: number
  /** That game's build, already drawn (see `render/build.ts`). */
  readonly build?: string | null
} & Parameters<typeof gameContribution>[0]) | null

export const SPOTLIGHT_TITLE = '🏆 Game of the Week'
export const SPOTLIGHT_WINDOW = 'Last 7 days · highest single-game performance score'
export const SPOTLIGHT_EMPTY = 'No tracked ranked games in the last seven days.'

export function spotlightLines(view: NonNullable<SpotlightView>): string[] {
  const contribution = gameContribution(view)
  return [
    `**${view.gameName}** · ${view.champion}`,
    `${queueName(view.queueId)} · ${discordTime(view.startedAt, 'd')}`,
    `**${fmtScore(view.score)}/10** performance score${contribution ? ` · ${contribution}` : ''}`,
  ]
}

export function spotlightEmbed(view: SpotlightView, thumbnailUrl?: string): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setTitle(SPOTLIGHT_TITLE)
    .setDescription(
      view ? [...spotlightLines(view), ...(view.build ? ['', view.build] : [])].join('\n') : SPOTLIGHT_EMPTY,
    )
    .setColor(0xfbbf24)
    .setFooter({ text: SPOTLIGHT_WINDOW })

  return view && thumbnailUrl ? embed.setThumbnail(thumbnailUrl) : embed
}
