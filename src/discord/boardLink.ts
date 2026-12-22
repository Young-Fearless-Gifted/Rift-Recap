/**
 * Links the bot's cards to the server's web page, when it has one.
 *
 * The page is off until someone runs `/webpage`, and then every card with a
 * matching section opens the page right there. The page links back the other
 * way, to the reports the bot posted.
 */
import { prisma } from '../db.ts'
import { env } from '../env.ts'
import { logger } from '../logger.ts'
import type { Post } from './poster.ts'
import { addBoardButton, type BoardTarget } from './render/boardButton.ts'

/** The post with a button to that part of the page, or as it was when there is no page. */
export async function withBoardLink(guildId: string, to: BoardTarget, post: Post): Promise<Post> {
  const base = env.WEB_BASE_URL
  if (!base) return post

  try {
    const guild = await prisma.guild.findUnique({ where: { id: guildId }, select: { webToken: true } })
    return guild?.webToken ? addBoardButton(post, { base, webToken: guild.webToken }, to) : post
  } catch (error) {
    // The button is an extra. Losing it must never lose the post.
    logger.warn({ error, guildId }, 'web page link unavailable; posting without it')
    return post
  }
}
