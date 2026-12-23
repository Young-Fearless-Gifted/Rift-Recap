/**
 * How the bot's messages point at a server's web page.
 *
 * A post the bot makes on its own gets a button, because that is where people
 * find out the page exists. A command's reply gets one small line at the very
 * bottom. Both are added to a finished post rather than drawn by each renderer,
 * so a card is the same card with or without a page to link to.
 */
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, TextDisplayBuilder } from 'discord.js'
import type { Post } from '../poster.ts'
import { MAX_COMPONENTS, countComponents } from './container.ts'
import { boardPageUrl, playerAnchor, type BoardSection } from './tokens.ts'

const LABELS: Record<BoardSection, string> = {
  cards: 'See the player cards',
  binder: 'See the binder',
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

const linkTo = (page: BoardPage, to: BoardTarget): { readonly url: string; readonly label: string } => {
  const [anchor, label] =
    typeof to === 'string'
      ? [to, LABELS[to]]
      : [playerAnchor(to.gameName, to.tagLine), 'See this player card']
  return { url: boardPageUrl(page.base, page.webToken, anchor), label }
}

/** The small line itself. The angle brackets keep Discord from unfurling a preview. */
export function boardLine(page: BoardPage, to: BoardTarget): string {
  const { url, label } = linkTo(page, to)
  return `-# 🌐 [${label}](<${url}>)`
}

/** The longest description Discord takes on an embed. */
const MAX_DESCRIPTION = 4_096

/** Put the small line under everything else in a post. */
export function addBoardLine(post: Post, page: BoardPage, to: BoardTarget): Post {
  const line = boardLine(page, to)

  if (post.kind === 'embed') {
    const described = [post.embed.data.description, line].filter(Boolean).join('\n\n')
    if (described.length <= MAX_DESCRIPTION) post.embed.setDescription(described)
  } else if (countComponents(post.container.toJSON()) + 1 <= MAX_COMPONENTS) {
    post.container.addTextDisplayComponents(new TextDisplayBuilder().setContent(line))
  }
  return post
}

/** Put the button under a post, beside any link button already there. */
export function addBoardButton(post: Post, page: BoardPage, to: BoardTarget): Post {
  const { url, label } = linkTo(page, to)
  const button = new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(label).setURL(url)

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
