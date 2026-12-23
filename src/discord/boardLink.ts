/**
 * Links the bot's messages to the server's web page, when it has one.
 *
 * The page is off until someone runs `/webpage`. From then on every command
 * ends with a small link to the part of the page that matches it, and the posts
 * the bot makes on its own carry a button. The page links back the other way,
 * to the reports the bot posted.
 */
import { prisma } from '../db.ts'
import { env } from '../env.ts'
import { logger } from '../logger.ts'
import type { Post } from './poster.ts'
import {
  addBoardButton,
  addBoardLine,
  boardLine,
  type BoardPage,
  type BoardTarget,
} from './render/boardLinks.ts'

/** This server's page, or null when it is off. A link is an extra, so it never throws. */
export async function pageOf(guildId: string): Promise<BoardPage | null> {
  const base = env.WEB_BASE_URL
  if (!base) return null

  try {
    const guild = await prisma.guild.findUnique({ where: { id: guildId }, select: { webToken: true } })
    return guild?.webToken ? { base, webToken: guild.webToken } : null
  } catch (error) {
    logger.warn({ error, guildId }, 'web page link unavailable; replying without it')
    return null
  }
}

/** A command's card with the small link under it. */
export async function withBoardLink(guildId: string, to: BoardTarget, post: Post): Promise<Post> {
  const page = await pageOf(guildId)
  return page ? addBoardLine(post, page, to) : post
}

/** The same small link for a command that answers in plain text. */
export async function withBoardLine(guildId: string, to: BoardTarget, content: string): Promise<string> {
  const page = await pageOf(guildId)
  return page ? `${content}\n${boardLine(page, to)}` : content
}

/** A post the bot makes on its own, with a button to the page. */
export async function withBoardButton(guildId: string, to: BoardTarget, post: Post): Promise<Post> {
  const page = await pageOf(guildId)
  return page ? addBoardButton(post, page, to) : post
}
