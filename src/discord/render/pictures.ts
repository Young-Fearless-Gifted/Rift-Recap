/**
 * The replies that are a picture: what the site draws, what goes under it, and
 * what it says to someone who cannot see it.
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
} from 'discord.js'
import { lineupHeading } from '../../features/duoRules.ts'
import type { DuoCard } from '../../features/duo.ts'
import type { LastGame } from '../../features/lastGame.ts'
import { MOMENTS } from '../../features/momentRules.ts'
import {
  donnieDescription,
  profileDescription,
  sessionLinksLine,
  type DonnieView,
  type DuoPairView,
  type ProfileView,
  type RecordsView,
  type SessionRecapView,
  type StackView,
} from '../embeds.ts'
import type { BoardPage } from './boardLinks.ts'
import { opggRow } from './container.ts'
import { stackPagerRow } from './stackPager.ts'
import { COLORS, championName, kda, pictureUrl, proudRecord, score } from './tokens.ts'

export interface Picture {
  /** Where the site draws it. Null when it cannot be drawn. */
  readonly url: string | null
  /** The same thing in a sentence or two, for someone who cannot see it. */
  readonly alt: string
  /** Small text under it, for what does not fit. */
  readonly text?: string | null
  readonly row?: ActionRowBuilder<ButtonBuilder> | null
  /** Everything it shows, for one worth keeping. Without it, it is drawn each time. */
  readonly shows?: string
}

type Page = BoardPage | null

export function pictureContainer(src: string, { alt, text, row }: Omit<Picture, 'url' | 'shows'>): ContainerBuilder {
  const container = new ContainerBuilder()
    .setAccentColor(COLORS.gold)
    .addMediaGalleryComponents(
      // Discord refuses a longer description.
      new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(src).setDescription(alt.slice(0, 1_024))),
    )
  if (text) container.addTextDisplayComponents(new TextDisplayBuilder().setContent(text))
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

export const donniePicture = (page: Page, puuid: string, view: DonnieView): Picture => ({
  // It draws a climb, so there is no picture until there is a rank and a game.
  url: page && view.road && view.games.length > 0 ? pictureUrl(page, 'donnie', puuid) : null,
  alt: donnieDescription(view),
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
    `${score(game.score)} performance score`,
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

const list = (items: readonly string[]): string =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`

export function recapPicture(page: Page, sessionId: string, view: SessionRecapView): Picture {
  const carry = view.players.find((player) => player.isCarry)
  const others = view.players
    .filter((player) => !player.isCarry)
    .map(({ gameName, champions = [] }) =>
      champions.length > 0 ? `**${gameName}** on ${list(champions.map(championName))}` : `**${gameName}**`,
    )
  const links = sessionLinksLine(view.gameLinks)
  return {
    url: page && view.carryGame ? pictureUrl(page, 'recap', sessionId) : null,
    alt: sentences(
      `${games(view.games)}, ${view.wins} win${view.wins === 1 ? '' : 's'}`,
      carry && `Carry of the Night: ${carry.gameName}`,
      ...(view.cards ?? []).map((card) => `${card.gameName} earned ${MOMENTS[card.kind].title}`),
    ),
    text: [
      others.length > 0 ? `-# Also there: ${others.join(' · ')}` : null,
      links && `-# ${links}`,
    ].filter(Boolean).join('\n') || null,
  }
}
