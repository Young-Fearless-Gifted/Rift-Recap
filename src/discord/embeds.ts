import { EmbedBuilder, escapeMarkdown } from 'discord.js'
import { BADGES, MVP, type BadgeKey } from '../matches/badges.ts'
import type { ScoreBreakdown } from '../matches/scoreLeague.ts'
import { AWARD_EMOJI, AWARD_LABELS, type Award, type WeeklyAwards, type WeeklyGoal } from '../features/awardRules.ts'
import { lineupHeading } from '../features/duoRules.ts'
import type { FrameKey } from '../features/frameRules.ts'
import { MOMENTS, type MomentKey } from '../features/momentRules.ts'
import type { PlayerCard } from '../features/playerCard.ts'
import type { RoadCard } from '../features/road.ts'
import {
  recentForm,
  roadStage,
  roadStats,
  tierName,
  type Road,
  type SoloForm,
  type SoloGame,
  type Voice,
} from '../features/roadRules.ts'
import type { Wrapped } from '../features/wrapped.ts'
import type { Skin } from './render/skins.ts'
import {
  COLORS,
  championName,
  codeBlock,
  discordTime,
  duration,
  kda,
  list,
  ordinal,
  padLeft,
  padRight,
  pct,
  proudRecord,
  proudScore,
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
  const subject = game ? [championName(game.champion), role].filter(Boolean).join(' ') : ''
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

/** The score when it is one to be proud of, and what they got for the game. */
export function rateScoreLine(value: number, award: string | null): string[] {
  const shown = proudScore(value)
  const line = [shown && `**${shown}/10** performance score`, award].filter(Boolean).join(' · ')
  return line ? [line] : []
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
      `**${championName(view.champion)}**${role ? ` · ${role}` : ''} · ${kda(view.kills, view.deaths, view.assists)}`,
      ...rateScoreLine(view.score, award),
      ...rateStats(view),
      ...(view.build ? [view.build] : []),
      ...rateScoringLines(view.scoring, view),
    ].join('\n'))
    .setColor(resultColor(view.win))
}

/** One friend in a report. */
export interface ReportMember {
  readonly gameName: string
  readonly tagLine: string
  readonly champion: string
  readonly role: string | null
  readonly kills: number
  readonly deaths: number
  readonly assists: number
  readonly isMvp: boolean
  /** What this game is remembered for: MVP, the card they earned, or their badge. */
  readonly honor: { readonly label: string; readonly color: string } | null
  /** The best thing they did in it: "2 objectives stolen". */
  readonly line: string | null
  /** The frame they put on their card. */
  readonly frame: FrameKey | null
  /* For the fold-out with the full stats. */
  readonly damageShare: number
  readonly killParticipation: number
  readonly csPerMinute: number
  readonly visionScore: number
}

/**
 * A report on one game friends played together.
 *
 * There is no score in it and no order of merit. The MVP is named and everyone
 * gets the best thing they did. It used to list all five by score, which put a
 * 3.9 next to the player who had stolen two dragons.
 */
export interface SquadReportView {
  readonly queueId: number
  readonly win: boolean
  readonly durationS: number
  /** How many friends were in it. */
  readonly size: number
  /** Where they finished in Arena. Null in every other mode. */
  readonly placement: number | null
  readonly teamKills: number
  readonly teamDeaths: number
  readonly teamAssists: number
  readonly dragons: number
  readonly barons: number
  readonly towers: number
  readonly heralds: number
  /** Top to Support. */
  readonly members: readonly ReportMember[]
  /** "FIVE-STACK", "TRIO". */
  readonly heading: string
  /** The one line worth saying about the game. */
  readonly line: string | null
  /** Their gold lead each minute, in a win with a timeline. */
  readonly lead: readonly number[] | null
  /** A card they all earned together. */
  readonly teamCard: { readonly title: string; readonly names: readonly string[] } | null
  readonly goal: WeeklyGoal | null
}

/** "WIN", "LOSS", or where they came in Arena. */
export const resultLabel = ({ win, placement }: Pick<SquadReportView, 'win' | 'placement'>): string =>
  placement ? `${ordinal(placement).toUpperCase()} PLACE` : win ? 'WIN' : 'LOSS'

const goalLine = ({ wins, target }: WeeklyGoal): string =>
  wins >= target ? `Weekly goal done: ${target} wins together` : `Weekly goal: ${wins} of ${target} wins together`

/** What goes under a report, whether it is a picture or words. */
export function reportNotes(view: Pick<SquadReportView, 'teamCard' | 'goal'>): string[] {
  return [
    ...(view.teamCard ? [`**${view.teamCard.title}** for ${list(view.teamCard.names)}`] : []),
    ...(view.goal ? [`-# ${goalLine(view.goal)}`] : []),
  ]
}

/** "**mimumashin** — Fiora · Top" and what they did. */
export const memberLines = (member: ReportMember): string[] => [
  `**${member.gameName}** — ${championName(member.champion)}${roleLabel(member.role) ? ` · ${roleLabel(member.role)}` : ''}`,
  `${kda(member.kills, member.deaths, member.assists)}${member.line ? `  ·  ${member.line}` : ''}`,
  ...(member.honor ? [`-# ${member.honor.label}`] : []),
]

/**
 * Everyone's numbers, for the fold-out. Only a code block lines columns up in
 * Discord, and this one is narrow enough not to wrap on a phone.
 */
export function statsTable(members: readonly ReportMember[]): string {
  const row = (...cells: readonly [string, string, string, string, string, string]): string =>
    cells.map((cell, n) => (n === 0 ? padRight(cell, 11) : padLeft(cell, [0, 9, 5, 5, 5, 4][n]!))).join('')
  return codeBlock([
    row('', 'KDA', 'DMG', 'KP', 'CS/m', 'VIS'),
    ...members.map((member) =>
      row(
        member.gameName, kda(member.kills, member.deaths, member.assists), pct(member.damageShare),
        pct(member.killParticipation), member.csPerMinute.toFixed(1), String(member.visionScore),
      ),
    ),
  ])
}

/** The report as an embed, for when nothing richer can be drawn. */
export function squadReport(view: SquadReportView): EmbedBuilder {
  const objectives = objectivesLine(view)
  const embed = new EmbedBuilder()
    .setAuthor({ name: `${queueName(view.queueId)} · ${resultLabel(view)} · ${duration(view.durationS)}` })
    .setTitle(`⚔️ ${view.heading}`)
    .setColor(resultColor(view.win))
    .addFields(
      { name: 'Team', value: kda(view.teamKills, view.teamDeaths, view.teamAssists), inline: true },
      ...(objectives ? [{ name: 'Objectives', value: objectives, inline: true }] : []),
      ...view.members.map((member) => {
        const [name = '', ...lines] = memberLines(member)
        return { name: name.replaceAll('**', ''), value: lines.join('\n'), inline: false }
      }),
    )

  const notes = reportNotes(view)
  if (notes.length > 0) embed.addFields({ name: 'Also', value: notes.join('\n'), inline: false })
  return view.line ? embed.setDescription(`*${view.line}*`) : embed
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
  /** "9/2/8" in the featured game. */
  readonly kda?: string
}

export function lineupPlayerLine(player: LineupPortrait): string {
  return `${roleLabel(player.role) ?? 'Role unavailable'} · ${player.gameName} on ${championName(player.champion)}${player.kda ? ` · ${player.kda}` : ''}${player.isMvp ? ' (MVP)' : ''}`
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
  readonly skin: number
  readonly quote: string | null
  readonly frame: FrameKey | null
  readonly titles: readonly MomentKey[]
  readonly champions: readonly string[]
  /** What the chosen champion can wear. Empty until one is chosen. */
  readonly skins: readonly Skin[]
  readonly frames: readonly FrameKey[]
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

/** The card in words, for the picture's description and for when there is no picture. */
export function momentAlert(view: MomentView): HighlightView {
  const { title, color } = MOMENTS[view.kind]
  return {
    emoji: '',
    heading: title.toUpperCase(),
    detail:
      `**${view.gameName}** · ${view.line}\n` +
      `${championName(view.champion)} · **${kda(view.kills, view.deaths, view.assists)}** · ${queueName(view.queueId)}\n` +
      `-# Card No. ${view.number}${view.times > 1 ? ` · their ${ordinal(view.times)} ${title}` : ''}`,
    accent: Number.parseInt(color.slice(1), 16),
    champion: view.champion,
  }
}

export interface RoadView extends Omit<RoadCard, 'games'> {
  /** Newest first, each with the champion's name and its small icon when there is one. */
  readonly games: readonly (SoloGame & { readonly championTag: string })[]
  readonly opggUrl?: string
}

export const roadTitle = ({ owner, goal }: Pick<RoadView, 'owner' | 'goal'>): string =>
  `${owner}’s road to ${tierName(goal)}`

const BAR_STEPS = 12

/** The big number, and the rank behind it. */
export function roadLines({ owner, goal, road, voice }: Pick<RoadView, 'owner' | 'goal' | 'road' | 'voice'>): string[] {
  if (!road) return ['No Solo/Duo rank yet. It shows up here after the next ranked game.']
  return [
    `**${roadStage(road.toGo, voice)}**`,
    road.toGo === 0 ? `# ${owner.toUpperCase()} IS ${goal}` : `# ${road.toGo} LP TO ${goal}`,
    `**${road.rank}** · ${road.lp} LP`,
  ]
}

/** Where they started on the left, the goal on the right, and how much of it is behind them. */
export function roadBarLines(road: Road | null): string[] {
  if (!road) return []
  // Rounded down, so the bar is only ever full once they are there.
  const filled = Math.floor(road.progress * BAR_STEPS)
  const start = road.steps[0]?.label.split(' ')[0] ?? ''
  return [
    `${start} ${'▰'.repeat(filled)}${'▱'.repeat(BAR_STEPS - filled)} ${tierName(road.goal)}`,
    ...(road.reachedAt
      ? [`Reached ${discordTime(road.reachedAt, 'd')}`]
      : road.climbed
        ? [`**+${road.climbed.lp} LP** since ${discordTime(road.climbed.since, 'd')}`]
        : []),
  ]
}

export function roadStatLines(form: SoloForm): string[] {
  const stats = roadStats(form).map(({ value, label }) => `**${value}** ${label}`)
  return stats.length > 0 ? [stats.join(' · ')] : []
}

export function roadBestLines(best: SoloGame | null, voice: Voice | null): string[] {
  if (!best) return []
  const shown = proudScore(best.score)
  return [
    ...(voice ? [`### “${voice.best}”`] : []),
    `Best game: ${championName(best.champion)} · **${kda(best.kills, best.deaths, best.assists)}**` +
      (shown ? ` · **${shown}/10** performance score` : ''),
  ]
}

export function roadGameLines({ games, form, voice }: Pick<RoadView, 'games' | 'form' | 'voice'>): string[] {
  if (games.length === 0) return ['No Solo/Duo games yet.']

  const recent = recentForm(games, form.winStreak)
  return [
    voice ? `### “${voice.games}”` : '### Latest games',
    ...(recent ? [recent] : []),
    ...games.map(
      (game) =>
        `**${game.win ? 'W' : 'L'}** · ${game.championTag} · ` +
        `${kda(game.kills, game.deaths, game.assists)} · ${discordTime(game.startedAt, 'R')}`,
    ),
  ]
}

/** What the picture shows, for someone who cannot see it. */
export const roadDescription = ({ owner, gameName, goal, road, form, games }: RoadView): string =>
  [
    road && (road.toGo === 0 ? `${owner} is ${tierName(goal)}` : `${owner} is ${road.toGo} LP from ${tierName(goal)}`),
    road && `${gameName}, ${road.rank}, ${road.lp} LP`,
    ...roadStats(form).map(({ value, label }) => `${value} ${label}`),
    recentForm(games, form.winStreak),
  ].filter(Boolean).join('. ')

export function roadEmbed(view: RoadView): EmbedBuilder {
  return new EmbedBuilder()
    .setTitle(roadTitle(view))
    .setColor(COLORS.gold)
    .setDescription(
      [
        ...(view.quote ? [`> *“${escapeMarkdown(view.quote)}”*`] : []),
        ...roadLines(view),
        ...roadBarLines(view.road),
        ...roadStatLines(view.form),
        ...roadBestLines(view.form.best, view.voice),
        ...roadGameLines(view),
      ].join('\n'),
    )
    .setFooter({ text: `${view.gameName}#${view.tagLine} · Ranked Solo/Duo` })
}

export interface ProfileView extends PlayerCard {
  readonly opggUrl?: string
}

/** The profile in words, for when there is no picture. */
export function profileLines(view: ProfileView): string[] {
  const owned = view.collection.filter((entry) => entry.count > 0)
  return [
    ...(view.title ? [`**${MOMENTS[view.title].title}**`] : []),
    ...(view.quote ? [`> *“${escapeMarkdown(view.quote)}”*`] : []),
    ...(view.rank ? [view.rank] : []),
    `**Collection** · ${owned.length} of ${view.collection.length}`,
    owned.length === 0
      ? '-# Do something special in a game to earn a card.'
      : owned.map(({ kind, count }) => `${MOMENTS[kind].title}${count > 1 ? ` ×${count}` : ''}`).join(' · '),
    ...(view.quests.length > 0 ? ['**Quests**'] : []),
    ...view.quests.map((quest) => `${quest.label} · ${quest.have}/${quest.need}`),
  ]
}

/** What the picture shows, for someone who cannot see it. */
export const profileDescription = (view: ProfileView): string =>
  [
    `${view.gameName}’s player card`,
    view.title && MOMENTS[view.title].title,
    view.quote && `“${view.quote}”`,
    view.rank,
    `${view.collection.filter((entry) => entry.count > 0).length} of ${view.collection.length} moments collected`,
    ...view.quests.map((quest) => `${quest.label}: ${quest.have} of ${quest.need}`),
  ].filter(Boolean).join('. ')

export function profileEmbed(view: ProfileView): EmbedBuilder {
  return new EmbedBuilder()
    .setTitle(`${view.gameName}#${view.tagLine}`)
    .setDescription(profileLines(view).join('\n'))
    .setColor(COLORS.gold)
}

/** One friend's night, shown in the best game they had. */
export interface NightPlayer {
  readonly gameName: string
  readonly games: number
  readonly isCarry: boolean
  /** What they played, most first. */
  readonly champions: readonly string[]
  readonly best: {
    readonly champion: string
    readonly kills: number
    readonly deaths: number
    readonly assists: number
  }
  /** The best card they earned that night, or null. */
  readonly honor: { readonly label: string; readonly color: string } | null
  readonly line: string | null
  /** The frame they put on their card. */
  readonly frame: FrameKey | null
}

/** One game of a night somebody played on their own. */
export interface NightGame {
  readonly champion: string
  readonly kills: number
  readonly deaths: number
  readonly assists: number
  readonly win: boolean
}

/** Two or more who were on a team together that night, and how it went. */
export interface NightStack {
  readonly names: readonly string[]
  readonly games: number
  readonly wins: number
  /** The modes they played, most games first. */
  readonly queueIds: readonly number[]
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

/** A whole night: everyone who played, alone or together, and each group that did. */
export interface SessionRecapView {
  readonly games: number
  readonly wins: number
  readonly friends: number
  readonly startedAt: Date
  readonly endedAt: Date
  /** The Carry of the Night first. */
  readonly players: readonly NightPlayer[]
  readonly stacks: readonly NightStack[]
  /** The games in order, when only one friend was playing. Empty otherwise. */
  readonly log: readonly NightGame[]
  /** The best story any of the games had to tell. */
  readonly story: string | null
  readonly gameLinks?: readonly SessionGameLink[]
  /** Moment cards earned that night, best kind first. */
  readonly cards: readonly { readonly kind: MomentKey; readonly number: number; readonly gameName: string }[]
  readonly goal: WeeklyGoal | null
}

const games = (n: number): string => `${n} game${n === 1 ? '' : 's'}`

export function sessionRecapHeading(view: SessionRecapView): string {
  return ['🌙 Night Recap', games(view.games), view.wins > 0 ? `${view.wins} win${view.wins === 1 ? '' : 's'}` : null]
    .filter(Boolean).join(' · ')
}

export function sessionRecapTime(view: SessionRecapView): string {
  return `${discordTime(view.startedAt, 'f')} – ${discordTime(view.endedAt, 't')}`
}

/** "**bibi + fumu** · 3 games · 2–1 · Swiftplay, ARAM" */
export const nightStackLine = (stack: NightStack): string =>
  [
    `**${stack.names.join(' + ')}**`,
    games(stack.games),
    proudRecord(stack.wins, stack.games - stack.wins),
    [...new Set(stack.queueIds.map(queueName))].join(', '),
  ].filter(Boolean).join(' · ')

export function sessionPlayerLine(player: NightPlayer): string {
  const { champion, kills, deaths, assists } = player.best
  const best = [`**${kda(kills, deaths, assists)}** on ${championName(champion)}`, player.honor?.label, player.line]
    .filter(Boolean).join(' · ')
  return `**${player.gameName}**${player.isCarry ? ' · 🌙 **Carry of the Night**' : ''}\n` +
    `${best}\n-# ${games(player.games)} on ${list(player.champions.map(championName))}`
}

/** What goes under the players. `drawn` leaves out what the picture has on it already. */
export function sessionNotes(view: SessionRecapView, drawn = false): string[] {
  return [
    ...(view.cards.length > 0
      ? [`-# Cards · ${view.cards.map((card) => `${MOMENTS[card.kind].title} for ${card.gameName}`).join(' · ')}`]
      : []),
    ...(view.goal && !drawn ? [`-# ${goalLine(view.goal)}`] : []),
    ...[sessionLinksLine(view.gameLinks)].filter((line) => line !== null).map((line) => `-# ${line}`),
  ]
}

export function sessionRecap(view: SessionRecapView): EmbedBuilder {
  return new EmbedBuilder()
    .setTitle(sessionRecapHeading(view))
    .setDescription([
      sessionRecapTime(view),
      view.story && `*${view.story}*`,
      view.stacks.map(nightStackLine).join('\n'),
      ...view.players.map(sessionPlayerLine),
      sessionNotes(view).join('\n'),
    ].filter(Boolean).join('\n\n'))
    .setColor(0xa78bfa)
}

export type WeeklyAwardsView = WeeklyAwards

/** "12/3/2026 – 12/10/2026" in each reader's own locale. */
export const awardsWindow = (view: Pick<WeeklyAwardsView, 'since' | 'until'>): string =>
  `${discordTime(view.since, 'd')} – ${discordTime(view.until, 'd')}`

export const awardLine = (award: Award): string =>
  `${AWARD_EMOJI[award.key]} **${AWARD_LABELS[award.key]}**\n**${award.subject}** · ${award.value}`

/** What goes under the awards. `drawn` leaves out what the picture has on it already. */
export function awardsNotes(view: WeeklyAwardsView, drawn = false): string[] {
  return [
    ...(view.also.length > 0 ? [`-# Also on the Rift this week: ${list(view.also)}`] : []),
    ...(view.goal && !drawn ? [`-# ${goalLine(view.goal)}`] : []),
  ]
}

/**
 * The Sunday awards. Awards only: an award nobody earned this week is left out
 * rather than given to whoever did least badly.
 */
export function weeklyAwardsEmbed(view: WeeklyAwardsView, thumbnailUrl?: string): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setTitle('🏅 Weekly Awards')
    .setColor(0xfacc15)
    .setDescription([awardsWindow(view), ...view.awards.map(awardLine), awardsNotes(view).join('\n')].filter(Boolean).join('\n\n'))
  return thumbnailUrl ? embed.setThumbnail(thumbnailUrl) : embed
}

export type WrappedView = Wrapped

export const wrappedTitle = ({ name, year }: Pick<WrappedView, 'name' | 'year'>): string => `${name}’s ${year}`

/** A year in review, in words. */
export const wrappedLines = (view: WrappedView): string[] => [
  `**${view.games}** games · **${view.hours}** hours`,
  view.stats.map(({ value, label }) => `**${value}** ${label}`).join(' · '),
  ...view.highlights.map(({ title, text }) => `**${title}** · ${text}`),
  `**Most played** · ${view.champions.map(({ champion, games: played }) => `${championName(champion)} (${played})`).join(' · ')}`,
].filter(Boolean)

export const wrappedEmbed = (view: WrappedView): EmbedBuilder =>
  new EmbedBuilder().setTitle(`🎁 ${wrappedTitle(view)}`).setColor(COLORS.gold).setDescription(wrappedLines(view).join('\n'))
