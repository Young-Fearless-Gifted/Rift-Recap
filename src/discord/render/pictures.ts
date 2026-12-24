/**
 * The posts and replies that are a picture: what the site draws, what goes
 * under it, and what it says to someone who cannot see it.
 *
 * Every one has a version in words as well. `withPicture` in `index.ts` uses
 * that when the page is off or the site does not answer.
 */
import {
  ActionRowBuilder,
  ContainerBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  TextDisplayBuilder,
  type ButtonBuilder,
  type CollapsibleBuilder,
} from 'discord.js'
import { QUEUE_LABELS } from '../../features/alertRules.ts'
import { AWARD_LABELS } from '../../features/awardRules.ts'
import { lineupHeading } from '../../features/duoRules.ts'
import type { DuoCard } from '../../features/duo.ts'
import type { RankUpHighlight } from '../../features/highlights.ts'
import type { LastGame } from '../../features/lastGame.ts'
import { MOMENTS } from '../../features/momentRules.ts'
import {
  awardsNotes,
  profileDescription,
  reportNotes,
  resultLabel,
  roadDescription,
  sessionNotes,
  wrappedLines,
  wrappedTitle,
  type DuoPairView,
  type ProfileView,
  type RecordsView,
  type RoadView,
  type SessionRecapView,
  type SquadReportView,
  type StackView,
  type WeeklyAwardsView,
  type WrappedView,
} from '../embeds.ts'
import type { BoardPage } from './boardLinks.ts'
import { opggRow, statsFold } from './container.ts'
import { stackPagerRow } from './stackPager.ts'
import { COLORS, championName, kda, list, pictureUrl, proudRecord, proudScore, queueName } from './tokens.ts'

export interface Picture {
  /** Where the site draws it. Null when it cannot be drawn. */
  readonly url: string | null
  /** The same thing in a sentence or two, for someone who cannot see it. */
  readonly alt: string
  /** Small text under it, for what does not fit. */
  readonly text?: string | null
  /** The numbers behind it, folded away under the text. */
  readonly fold?: CollapsibleBuilder | null
  readonly row?: ActionRowBuilder<ButtonBuilder> | null
  /** Everything it shows, for one worth keeping. Without it, it is drawn each time. */
  readonly shows?: string
}

type Page = BoardPage | null

export function pictureContainer(src: string, { alt, text, fold, row }: Omit<Picture, 'url' | 'shows'>): ContainerBuilder {
  const container = new ContainerBuilder()
    .setAccentColor(COLORS.gold)
    .addMediaGalleryComponents(
      // Discord refuses a longer description.
      new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(src).setDescription(alt.slice(0, 1_024))),
    )
  if (text) container.addTextDisplayComponents(new TextDisplayBuilder().setContent(text))
  if (fold) container.addCollapsibleComponents(fold)
  return row ? container.addActionRowComponents(row) : container
}

const sentences = (...parts: readonly (string | null | undefined | false)[]): string =>
  parts.filter(Boolean).join('. ')

const games = (n: number): string => `${n} game${n === 1 ? '' : 's'}`

export const profilePicture = (page: Page, puuid: string, view: ProfileView): Picture => ({
  url: page && pictureUrl(page, 'profile', puuid),
  alt: profileDescription(view),
  row: view.opggUrl ? opggRow(view.opggUrl) : null,
})

export const roadPicture = (page: Page, puuid: string, view: RoadView): Picture => ({
  // It draws a climb, so there is no picture until there is a rank and a game.
  url: page && view.road && view.games.length > 0 ? pictureUrl(page, view.voice ? 'donnie' : 'road', puuid) : null,
  alt: roadDescription(view),
  row: view.opggUrl ? opggRow(view.opggUrl) : null,
})

/** The build stays in text, where hovering an icon says what it is. */
export const ratePicture = (
  page: Page,
  puuid: string,
  game: LastGame,
  view: { readonly build?: string | null; readonly opggUrl: string },
): Picture => ({
  url: page && pictureUrl(page, 'rate', puuid),
  alt: sentences(
    `${game.gameName} on ${championName(game.champion)}: ${kda(game.kills, game.deaths, game.assists)}, ${game.win ? 'a win' : 'a loss'}`,
    proudScore(game.score) && `${proudScore(game.score)} performance score`,
    ...game.standouts.map(({ value, label }) => `${value} ${label}`),
    game.card && `Earned ${MOMENTS[game.card.kind].title}, card No. ${game.card.number}`,
  ),
  text: view.build,
  row: opggRow(view.opggUrl),
})

const PAIRS_SHOWN = 8

export function duoPicture(
  page: Page,
  duo: DuoCard,
  { pair = [], others = [] }: { readonly pair?: readonly string[]; readonly others?: readonly DuoPairView[] },
): Picture {
  const lines = others
    .slice(0, PAIRS_SHOWN)
    .map(({ nameA, nameB, wins, losses }) => `${nameA} + ${nameB} ${proudRecord(wins, losses) ?? ''}`.trim())
  return {
    url: page && pictureUrl(page, 'duo', ...pair),
    alt: sentences(
      `${duo.crowned ? 'Best duo: ' : ''}${duo.names.join(' and ')}`,
      `${games(duo.games)} together`,
      proudRecord(duo.wins, duo.losses),
      duo.best && `Best game together: ${duo.best.players.map(({ champion, kda }) => `${championName(champion)} ${kda}`).join(' and ')}`,
    ),
    text: lines.length > 0 ? `-# ${lines.join(' · ')}` : null,
  }
}

export function stackPicture(page: Page, view: StackView): Picture {
  const { bestFive: five, page: at = 0, totalLineups = 1 } = view
  const next = five?.milestones?.next
  const wins = proudRecord(view.wins, view.losses)
  return {
    url: page && five?.featuredGame ? pictureUrl(page, 'stack', String(at)) : null,
    alt: five
      ? sentences(
          `${lineupHeading(five.crowned, at, totalLineups, five.isMostPlayed)}: ${five.names.join(', ')}`,
          `${games(five.games)} together`,
          proudRecord(five.wins, five.losses),
          five.featuredGame?.players
            .map((player) => [player.gameName, championName(player.champion), player.kda].filter(Boolean).join(' '))
            .join(', '),
        )
      : '',
    text:
      `-# All five-stack games: ${view.games} played${wins ? `, ${wins}` : ''}.` +
      (next ? ` Next milestone: ${next}.` : ''),
    row: stackPagerRow(at, totalLineups),
    shows: JSON.stringify(view),
  }
}

export const recordsPicture = (page: Page, { rows }: RecordsView): Picture => ({
  url: page && rows.length > 0 ? pictureUrl(page, 'records') : null,
  alt: sentences(...rows.map((row) => `${row.label}: ${row.value}, ${row.gameName}`)),
})

/** Everyone and every stack is on the picture, so only the small print goes under it. */
export function recapPicture(page: Page, sessionId: string, view: SessionRecapView): Picture {
  const carry = view.players.find((player) => player.isCarry)
  return {
    // Games typed in by hand have no champions to draw.
    url: page && view.players.length > 0 ? pictureUrl(page, 'recap', sessionId) : null,
    alt: sentences(
      [games(view.games), proudRecord(view.wins, view.games - view.wins)].filter(Boolean).join(', '),
      carry && `Carry of the Night: ${carry.gameName}`,
      ...view.players.map(({ gameName, best, honor, line }) =>
        [`${gameName} ${kda(best.kills, best.deaths, best.assists)} on ${championName(best.champion)}`, honor?.label, line].filter(Boolean).join(', '),
      ),
      ...view.stacks.map((stack) =>
        [`${list(stack.names)}, ${games(stack.games)} together`, proudRecord(stack.wins, stack.games - stack.wins)].filter(Boolean).join(', '),
      ),
      view.story?.replace(/\.$/, ''),
    ),
    text: sessionNotes(view, true).join('\n') || null,
  }
}

/** A game friends played together. Everyone's numbers are a tap away under it. */
export const reportPicture = (page: Page, matchId: string, view: SquadReportView): Picture => ({
  url: page && pictureUrl(page, 'report', matchId),
  alt: sentences(
    `${view.heading}, ${resultLabel(view).toLowerCase()} in ${queueName(view.queueId)}`,
    view.line?.replace(/\.$/, ''),
    ...view.members.map((member) =>
      [
        `${member.gameName} ${kda(member.kills, member.deaths, member.assists)} on ${championName(member.champion)}`,
        member.honor?.label, member.line,
      ].filter(Boolean).join(', '),
    ),
  ),
  text: reportNotes(view).join('\n') || null,
  fold: statsFold(view.members),
})

export const rankUpPicture = (
  page: Page,
  { puuid, queue, gameName, from, to }: Pick<RankUpHighlight, 'puuid' | 'queue' | 'gameName' | 'from' | 'to'>,
): Picture => ({
  url: page && pictureUrl(page, 'rankup', puuid, queue),
  alt: `${gameName} is ${to}, up from ${from} in ${QUEUE_LABELS[queue] ?? queue}`,
})

/** `at` is when they were worked out, so the site works out the very same week. */
export const awardsPicture = (page: Page, at: number, view: WeeklyAwardsView): Picture => ({
  url: page && pictureUrl(page, 'awards', String(at)),
  alt: sentences(...view.awards.map((award) => `${AWARD_LABELS[award.key]}: ${award.subject}, ${award.value}`)),
  text: awardsNotes(view, true).join('\n') || null,
})

/** Without a player it is the whole server's year. */
export const wrappedPicture = (page: Page, view: WrappedView, puuid?: string): Picture => ({
  url: page && pictureUrl(page, 'wrapped', String(view.year), ...(puuid ? [puuid] : [])),
  alt: sentences(wrappedTitle(view), ...wrappedLines(view).map((line) => line.replaceAll('**', ''))),
})
