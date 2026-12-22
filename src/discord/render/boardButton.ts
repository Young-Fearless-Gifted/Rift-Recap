/**
 * The button that opens a server's web page from one of the bot's cards.
 *
 * Added to a finished post rather than drawn by each renderer, so a card is
 * the same card with or without a page to link to.
 */
import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js'
import type { Post } from '../poster.ts'
import { MAX_COMPONENTS, countComponents } from './container.ts'
import { boardPageUrl, playerAnchor, type BoardSection } from './tokens.ts'

const LABELS: Record<BoardSection, string> = {
  cards: 'See the player cards',
  records: 'See the records to beat',
  week: 'See this week’s board',
  duos: 'See the duos',
  games: 'See the latest games',
}

/** A part of the page, or one player's card on it. */
export type BoardTarget = BoardSection | { readonly gameName: string; readonly tagLine: string }

export interface BoardPage {
  readonly base: string
  readonly webToken: string
}

/** Put the button under a post, beside any link button already there. */
export function addBoardButton(post: Post, page: BoardPage, to: BoardTarget): Post {
  const [anchor, label] =
    typeof to === 'string'
      ? [to, LABELS[to]]
      : [playerAnchor(to.gameName, to.tagLine), 'See this player card']
  const button = new ButtonBuilder()
    .setStyle(ButtonStyle.Link)
    .setLabel(label)
    .setURL(boardPageUrl(page.base, page.webToken, anchor))

  if (post.kind === 'embed') {
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(button)
    return { ...post, components: [...(post.components ?? []), row] }
  }

  const { container } = post
  const used = countComponents(container.toJSON())
  const last = container.components.at(-1)
  // A card over the limit is refused outright, so a full one goes without.
  if (last instanceof ActionRowBuilder) {
    if (used + 1 <= MAX_COMPONENTS) (last as ActionRowBuilder<ButtonBuilder>).addComponents(button)
  } else if (used + 2 <= MAX_COMPONENTS) {
    container.addActionRowComponents(new ActionRowBuilder<ButtonBuilder>().addComponents(button))
  }
  return post
}
