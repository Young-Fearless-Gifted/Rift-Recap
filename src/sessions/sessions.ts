/**
 * Sessions: a run of squad games with gaps under SESSION_GAP_MS.
 *
 * `recordSessionGame` attaches each squad game as it is processed;
 * `closeIdleSessions` runs on every poll tick, finds sessions that have gone
 * quiet, and posts their recap. The recap timestamp is written before the post,
 * so a recap goes out once.
 */
import { prisma } from '../db.ts'
import { logger } from '../logger.ts'
import { pageOf, withBoardButton } from '../discord/boardLink.ts'
import { post } from '../discord/poster.ts'
import { isFreshEnoughToPost } from '../matches/squad.ts'
import { renderSessionRecap, withPicture } from '../discord/render/index.ts'
import { recapPicture } from '../discord/render/pictures.ts'
import {
  isDueForRecap,
  joinsSession,
} from './sessionRules.ts'
import { buildSessionRecapView } from './recap.ts'

export { SESSION_GAP_MS } from './sessionRules.ts'

/**
 * Attach a squad game to the server's open session, or start a new one.
 *
 * Idempotent: re-processing the same match re-attaches it to the same session
 * instead of creating a second one.
 */
export async function recordSessionGame(guildId: string, matchId: string): Promise<string> {
  const match = await prisma.match.findUniqueOrThrow({
    where: { matchId },
    select: { startedAt: true, durationS: true },
  })

  // Session boundaries are measured from when a game ended, not when it began.
  const endedAt = new Date(match.startedAt.getTime() + match.durationS * 1000)

  const existing = await prisma.sessionMatch.findFirst({
    where: { matchId, session: { guildId } },
    select: { sessionId: true },
  })
  if (existing) return existing.sessionId

  // A game that just happened only joins an open session: one whose recap has
  // gone out is finished, and a late game deserves a recap of its own. A game
  // recovered after an outage gets no recap either way, so it goes back to the
  // night it was played, closed or not.
  const recovered = !isFreshEnoughToPost(match.startedAt)
  const sessions = await prisma.session.findMany({
    where: { guildId, ...(recovered ? {} : { recapPostedAt: null }) },
    orderBy: { lastGameAt: 'desc' },
    select: { id: true, startedAt: true, lastGameAt: true },
  })
  const joined = sessions.find((session) =>
    joinsSession(
      { startedAt: session.startedAt, endedAt: session.lastGameAt },
      { startedAt: match.startedAt, endedAt },
    ),
  )

  if (joined) {
    await prisma.session.update({
      where: { id: joined.id },
      data: {
        // A recovered game can sit either side of the session's current edges.
        startedAt: match.startedAt < joined.startedAt ? match.startedAt : joined.startedAt,
        lastGameAt: endedAt > joined.lastGameAt ? endedAt : joined.lastGameAt,
      },
    })
    await prisma.sessionMatch.create({ data: { sessionId: joined.id, matchId } })
    return joined.id
  }

  const session = await prisma.session.create({
    data: { guildId, startedAt: match.startedAt, lastGameAt: endedAt },
  })
  await prisma.sessionMatch.create({ data: { sessionId: session.id, matchId } })
  logger.debug({ guildId, sessionId: session.id, matchId }, 'session started')
  return session.id
}

/**
 * Close every session that has gone quiet and post its recap.
 *
 * `recapPostedAt` is written before the post, so a crash between the two costs
 * a recap rather than causing a duplicate — the safer direction for a channel
 * other people read.
 */
export async function closeIdleSessions(now: number = Date.now()): Promise<number> {
  const open = await prisma.session.findMany({
    where: { recapPostedAt: null },
    select: { id: true, guildId: true, lastGameAt: true },
  })

  let posted = 0

  for (const session of open) {
    if (!isDueForRecap(session.lastGameAt, now)) continue

    // A session built by a backfill is closed quietly. Without this, the first
    // run after importing old games would post a recap for every past night.
    const stale = !isFreshEnoughToPost(session.lastGameAt, now)

    const view = stale ? null : await buildSessionRecapView(session.id)
    await prisma.session.update({
      where: { id: session.id },
      data: { recapPostedAt: new Date(now) },
    })
    if (stale) {
      logger.debug({ sessionId: session.id }, 'session closed without a recap: too old')
      continue
    }
    if (!view) continue

    const guild = await prisma.guild.findUnique({ where: { id: session.guildId } })
    if (!guild?.reportChannelId) continue

    const picture = recapPicture(await pageOf(session.guildId), session.id, view)
    const drawn = await withPicture(picture, () => renderSessionRecap(view))
    const recap = await withBoardButton(session.guildId, 'games', drawn)
    if (await post(guild.reportChannelId, recap)) posted += 1
    logger.info({ sessionId: session.id, guildId: session.guildId }, 'session recap posted')
  }

  return posted
}
