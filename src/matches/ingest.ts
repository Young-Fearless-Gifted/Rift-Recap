import type { Prisma } from '../generated/client.ts'
import { prisma } from '../db.ts'
import { logger } from '../logger.ts'
import { pollIntervalFor } from '../poller/minHeap.ts'
import { riot } from '../riot/riot.ts'
import { matchSummary } from '../riot/schemas.ts'
import { recordPerformances } from './performances.ts'
import { processMatch } from './processMatch.ts'
import { runAlerts } from '../features/alerts.ts'
import { TRACKED_QUEUE_IDS } from './squad.ts'

/** How far back a single poll looks. Five covers a long session between polls. */
export const MATCH_FETCH_COUNT = 5

/**
 * How far back a freshly linked player is read.
 *
 * Twenty-one Riot calls at worst — one for the id list, twenty for details —
 * which fits inside a single 100-per-2-minutes window with room for the
 * poller to keep working around it.
 */
export const BACKFILL_FETCH_COUNT = 20

const TRACKED: readonly number[] = Object.values(TRACKED_QUEUE_IDS)

export interface PollResult {
  readonly nextPollAt: Date
  readonly newMatchIds: readonly string[]
}

export interface PollOptions {
  /** How many of their recent matches to look at. */
  readonly count?: number
  /**
   * Whether anything found may be announced. False when reading a player's
   * history on `/link`: those games are days old and posting them would
   * dump history into a channel other people read.
   */
  readonly post?: boolean
}

/**
 * Fetch one player's recent matches and store any we have not seen.
 *
 * The dedup check happens before any match detail is fetched, so a game with
 * five linked players costs one match request rather than five.
 */
export async function pollPlayer(puuid: string, options: PollOptions = {}): Promise<PollResult> {
  const post = options.post ?? true
  const recentIds = await riot.getMatchIds(puuid, options.count ?? MATCH_FETCH_COUNT)

  const known = await prisma.match.findMany({
    where: { matchId: { in: [...recentIds] } },
    select: { matchId: true },
  })
  const knownIds = new Set(known.map((match) => match.matchId))

  // Riot returns newest first; store oldest first so timelines read forward.
  const unseen = recentIds.filter((id) => !knownIds.has(id)).reverse()
  const stored: string[] = []

  for (const matchId of unseen) {
    const raw = await riot.getMatch(matchId)
    const match = matchSummary.parse(raw)

    if (!TRACKED.includes(match.info.queueId)) {
      logger.debug({ matchId, queueId: match.info.queueId }, 'skipping untracked queue')
      continue
    }

    const startedAt = new Date(match.info.gameStartTimestamp ?? match.info.gameCreation)
    // A game is invisible until it ends, so "recently played" is measured from
    // the end. Same rule as session boundaries.
    const endedAt = new Date(startedAt.getTime() + match.info.gameDuration * 1_000)

    await prisma.match.upsert({
      where: { matchId },
      create: {
        matchId,
        game: 'LOL',
        queueId: match.info.queueId,
        startedAt,
        durationS: match.info.gameDuration,
        raw: raw as Prisma.InputJsonValue,
      },
      // Already stored by a concurrent poll — leave it alone.
      update: {},
    })
    stored.push(matchId)

    const scored = await recordPerformances(matchId, match)
    if (scored > 0) {
      logger.debug({ matchId, scored }, 'scored linked players')
      await processMatch(matchId, match, { post })
      await runAlerts(matchId, match, { post })
    }

    // Everyone linked who played in this game becomes Active, not just whoever
    // we happened to poll. That is how the whole squad speeds up together.
    const playedAt = match.info.participants.map((participant) => participant.puuid)
    await prisma.player.updateMany({
      where: {
        puuid: { in: playedAt },
        OR: [{ lastMatchAt: null }, { lastMatchAt: { lt: endedAt } }],
      },
      data: { lastMatchAt: endedAt, nextPollAt: new Date() },
    })
  }

  const nextPollAt = await scheduleNextPoll(puuid)
  return { nextPollAt, newMatchIds: stored }
}

/** A game ended in the last hour polls every 2 minutes; otherwise every 20. */
async function scheduleNextPoll(puuid: string): Promise<Date> {
  const player = await prisma.player.findUnique({
    where: { puuid },
    select: { lastMatchAt: true },
  })

  const now = Date.now()
  const nextPollAt = new Date(now + pollIntervalFor(player?.lastMatchAt ?? null, now))

  await prisma.player.update({ where: { puuid }, data: { nextPollAt } })
  return nextPollAt
}
