/**
 * Sessions: a night's games, with gaps under SESSION_GAP_MS between them.
 *
 * Every game a linked player is in counts, alone or together. When only games
 * played together did, 11 of the first 18 days had no recap at all.
 *
 * `recordSessionGame` attaches each game as it is processed, and
 * `recordTypedGames` the ones someone typed in; `closeIdleSessions` runs on
 * every poll tick, finds sessions that have gone quiet, and posts their recap.
 * The recap timestamp is written before the post, so a recap goes out once.
 */
import { prisma } from '../db.ts'
import { logger } from '../logger.ts'
import { pageOf, withBoardButton } from '../discord/boardLink.ts'
import { post } from '../discord/poster.ts'
import { isFreshEnoughToPost } from '../matches/squad.ts'
import { renderSessionRecap, withPicture } from '../discord/render/index.ts'
import { recapPicture } from '../discord/render/pictures.ts'
import { isDueForRecap, joinsSession, worthARecap, type Span, type TypedTally } from './sessionRules.ts'
import { sessionRecapView } from './recap.ts'

export { SESSION_GAP_MS } from './sessionRules.ts'

/**
 * The session a stretch of play belongs to, made long enough to hold it, or a new one.
 *
 * A game that just happened only joins an open session: one whose recap has
 * gone out is finished, and a late game deserves a recap of its own. A game
 * recovered after an outage gets no recap either way, so it goes back to the
 * night it was played, closed or not.
 */
async function sessionFor(guildId: string, played: Span, recovered = false): Promise<string> {
  const sessions = await prisma.session.findMany({
    where: { guildId, ...(recovered ? {} : { recapPostedAt: null }) },
    orderBy: { lastGameAt: 'desc' },
    select: { id: true, startedAt: true, lastGameAt: true },
  })
  const joined = sessions.find((session) =>
    joinsSession({ startedAt: session.startedAt, endedAt: session.lastGameAt }, played),
  )
  if (!joined) {
    const session = await prisma.session.create({
      data: { guildId, startedAt: played.startedAt, lastGameAt: played.endedAt },
    })
    logger.debug({ guildId, sessionId: session.id }, 'session started')
    return session.id
  }

  await prisma.session.update({
    where: { id: joined.id },
    data: {
      // A recovered game can sit either side of the session's current edges.
      startedAt: played.startedAt < joined.startedAt ? played.startedAt : joined.startedAt,
      lastGameAt: played.endedAt > joined.lastGameAt ? played.endedAt : joined.lastGameAt,
    },
  })
  return joined.id
}

/**
 * Attach a game to the server's open session, or start a new one.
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

  const recovered = !isFreshEnoughToPost(match.startedAt)
  const sessionId = await sessionFor(guildId, { startedAt: match.startedAt, endedAt }, recovered)
  await prisma.sessionMatch.create({ data: { sessionId, matchId } })
  return sessionId
}

/** Nobody knows when a typed game began, so each one is taken to be about this long. */
const TYPED_GAME_MS = 15 * 60_000

/** No game is over sooner than this. */
const SHORTEST_GAME_MS = 8 * 60_000

/**
 * Put games someone typed in into tonight's session. They have only just been
 * played, so the session is open for as long after them as after any other game.
 *
 * Null when they are there already: two friends who type in the same games do it
 * within minutes, and the same friends cannot have played that many more by then.
 */
export async function recordTypedGames(guildId: string, tally: TypedTally, now = new Date()): Promise<string | null> {
  const games = tally.wins + tally.losses
  const played = { ...tally, puuids: [...tally.puuids].sort() }
  const before = (ms: number): Date => new Date(now.getTime() - games * ms)

  const already = await prisma.typedGames.count({
    where: { guildId, queueId: played.queueId, puuids: { equals: played.puuids }, playedAt: { gt: before(SHORTEST_GAME_MS) } },
  })
  if (already > 0) return null

  const sessionId = await sessionFor(guildId, { startedAt: before(TYPED_GAME_MS), endedAt: now })
  const { id } = await prisma.typedGames.create({ data: { ...played, guildId, sessionId, playedAt: now } })
  return id
}

/** Take typed games back out, for someone who was in them. False once the recap has told everyone. */
export async function removeTypedGames(id: string, puuid: string): Promise<boolean> {
  const { count } = await prisma.typedGames.deleteMany({
    where: { id, puuids: { has: puuid }, session: { recapPostedAt: null } },
  })
  return count > 0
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

    const view = stale ? null : await sessionRecapView(session.id)
    await prisma.session.update({
      where: { id: session.id },
      data: { recapPostedAt: new Date(now) },
    })
    if (stale) {
      logger.debug({ sessionId: session.id }, 'session closed without a recap: too old')
      continue
    }
    if (!view || !worthARecap(view)) continue

    const guild = await prisma.guild.findUnique({ where: { id: session.guildId } })
    if (!guild?.reportChannelId) continue

    const picture = recapPicture(await pageOf(session.guildId), session.id, view)
    const drawn = await withPicture(picture, () => renderSessionRecap(view))
    const recap = await withBoardButton(session.guildId, 'games', drawn)
    if (await post(guild.reportChannelId, recap, { cheer: true })) posted += 1
    logger.info({ sessionId: session.id, guildId: session.guildId }, 'session recap posted')
  }

  return posted
}
