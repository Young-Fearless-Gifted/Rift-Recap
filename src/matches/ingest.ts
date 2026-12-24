import type { Prisma } from '../generated/client.ts'
import { prisma } from '../db.ts'
import { logger } from '../logger.ts'
import { pollIntervalFor } from '../poller/minHeap.ts'
import { MATCH_IDS_PAGE, RiotApiError } from '../riot/client.ts'
import { riot } from '../riot/riot.ts'
import { matchSummary, type GameStory, type MatchSummary, type ScoringContext } from '../riot/schemas.ts'
import { recordPerformances } from './performances.ts'
import { processMatch } from './processMatch.ts'
import { announce, recordEarned, type Earned } from '../features/alerts.ts'
import { refreshRanksOf } from '../features/rank.ts'
import { historySince, pendingGames, readAllPages } from './recovery.ts'
import { isFreshEnoughToPost, isFriendsQueue, isRankedQueue, playedTogether } from './squad.ts'
import { REMAKE_THRESHOLD_S } from './scoreLeague.ts'
import { championBaselines, timelinePhaseScores } from './scoringContext.ts'
import { storyOf } from './story.ts'

/**
 * How far back a freshly linked player is read.
 *
 * At most 41 Riot calls: one ID list, 20 match details and 20 timelines.
 * All requests share the existing regional limiter.
 */
export const BACKFILL_FETCH_COUNT = 20

const CHAMPION_HISTORY_MS = 90 * 24 * 60 * 60_000
const CHAMPION_HISTORY_LIMIT = 1_200

/** What the bot adds to Riot's own record of a game: the scoring context, and how the game went. */
interface Extras {
  readonly riftRecapScoring: ScoringContext
  readonly riftRecapStory?: GameStory
}

async function readExtras(matchId: string, match: MatchSummary, startedAt: Date): Promise<Extras> {
  const [timeline, history] = await Promise.allSettled([
    riot.getMatchTimeline(matchId),
    prisma.performance.findMany({
      where: {
        champion: { in: [...new Set(match.info.participants.map((player) => player.championName))] },
        role: { not: null },
        match: {
          game: 'LOL',
          queueId: match.info.queueId,
          startedAt: { gte: new Date(startedAt.getTime() - CHAMPION_HISTORY_MS), lt: startedAt },
        },
      },
      orderBy: [{ match: { startedAt: 'desc' } }, { matchId: 'asc' }, { puuid: 'asc' }],
      take: CHAMPION_HISTORY_LIMIT,
      select: {
        puuid: true, champion: true, role: true, kills: true, deaths: true, assists: true,
        killParticipation: true, damageShare: true, csPerMinute: true, goldPerMinute: true,
        visionPerMinute: true,
      },
    }),
  ])
  if (timeline.status === 'rejected') {
    logger.warn({ matchId, error: timeline.reason }, 'scoring timeline unavailable; using match summary')
  }
  if (history.status === 'rejected') {
    logger.warn({ matchId, error: history.reason }, 'champion baselines unavailable; using role benchmarks')
  }
  return {
    riftRecapScoring: {
      phases: timeline.status === 'fulfilled' ? timelinePhaseScores(match, timeline.value) : {},
      championBaselines: history.status === 'fulfilled' ? championBaselines(history.value.map((row) => ({
        ...row, kda: (row.kills + row.assists) / Math.max(row.deaths, 1),
      }))) : {},
    },
    riftRecapStory: timeline.status === 'fulfilled' ? storyOf(match, timeline.value) : undefined,
  }
}

export interface PollResult {
  readonly nextPollAt: Date
  readonly newMatchIds: readonly string[]
}

export interface PollOptions {
  /**
   * Read only this many of their newest ranked games, whatever their dates.
   * Used by `/link`. Without it, a poll reads everything since the last one.
   */
  readonly latest?: number
  /**
   * Whether anything found may be announced. False when reading a player's
   * history on `/link`: those games are days old and posting them would
   * dump history into a channel other people read.
   */
  readonly post?: boolean
}

/** Games the bot has looked at and does not keep, so each is fetched once. */
const untrackedIds = new Set<string>()

/**
 * Fetch every ranked game this player has finished since they were last
 * checked, and every other game they played with a linked friend, and store
 * any we have not seen.
 *
 * However long the bot was away, the next poll reads the whole gap. Games
 * older than the freshness window are stored, scored and counted without a
 * post, so catching up never floods a channel.
 *
 * The dedup check happens before any match detail is fetched, so a game with
 * five linked players normally costs one match and one timeline request.
 */
export async function pollPlayer(puuid: string, options: PollOptions = {}): Promise<PollResult> {
  const post = options.post ?? true
  const { latest } = options
  const startedPollAt = new Date()

  const player = await prisma.player.findUniqueOrThrow({
    where: { puuid },
    select: { historyCheckedAt: true, createdAt: true },
  })
  const since = historySince(player)
  const ids =
    latest !== undefined
      ? await riot.getRankedMatchIds(puuid, { count: latest })
      : await idsSince(puuid, since)

  const known = await prisma.match.findMany({
    where: { matchId: { in: ids } },
    select: {
      matchId: true,
      durationS: true,
      performances: { where: { puuid }, select: { puuid: true } },
    },
  })
  const pending = pendingGames(
    ids.filter((id) => !untrackedIds.has(id)),
    known.map(({ performances, ...match }) => ({ ...match, scored: performances.length > 0 })),
  )

  const stored: string[] = []
  const recovered = new Set<string>()
  let complete = true

  for (const [index, { matchId, isStored }] of pending.entries()) {
    try {
      const match = isStored ? await storedMatch(matchId) : await fetchMatch(matchId)
      if (!match) {
        untrackedIds.add(matchId)
        continue
      }
      if (!isStored) stored.push(matchId)

      // A game that was already stored has been announced already, if it was
      // ever going to be. Scoring it for one more player must stay quiet.
      const { fresh } = await processGame(matchId, match, {
        post: post && !isStored,
        catchingUp: index < pending.length - 1,
      })
      if (!fresh && isRankedQueue(match.info.queueId)) for (const { puuid: played } of match.info.participants) recovered.add(played)
    } catch (error) {
      // The key itself was refused, so every other game would fail the same way.
      if (error instanceof RiotApiError && (error.status === 401 || error.status === 403)) throw error

      // Riot can list a game moments before it will serve it. The overlap asks
      // again for a day; a match still missing after that is not coming.
      const gone = error instanceof RiotApiError && error.status === 404
      if (!gone) complete = false
      logger.warn({ error, matchId, puuid }, 'game skipped for now; the next poll tries it again')
    }
  }

  // One rank read per player for the whole catch-up, not one per old game.
  if (post && recovered.size > 0) await refreshRanksOf([...recovered])

  if (stored.length > MANY_GAMES) {
    logger.info({ puuid, games: stored.length, since }, 'caught up on games missed while offline')
  }

  // Only a complete read of the whole gap moves the point the next one starts
  // from. A partial one leaves it, so nothing that failed can be skipped over.
  const checked = complete && latest === undefined ? startedPollAt : null
  const nextPollAt = await scheduleNextPoll(puuid, checked)
  return { nextPollAt, newMatchIds: stored }
}

/** More than one poll normally finds, so worth a line in the log. */
const MANY_GAMES = 2

/** Every id since then, whatever the mode. The list does not say which mode, so the game has to. */
const idsSince = (puuid: string, since: Date): Promise<string[]> =>
  readAllPages((start) => riot.getMatchIds(puuid, { start, count: MATCH_IDS_PAGE, since }), MATCH_IDS_PAGE)

/** Every ranked game, and any other that linked friends played on the same team. */
async function isKept(match: MatchSummary): Promise<boolean> {
  if (isRankedQueue(match.info.queueId)) return true
  if (!isFriendsQueue(match.info.queueId)) return false

  const { participants } = match.info
  return playedTogether(
    participants,
    await prisma.guildMember.findMany({
      where: { puuid: { in: participants.map((player) => player.puuid) } },
      select: { guildId: true, puuid: true },
    }),
  )
}

/** Fetch and store one match. Null when it is not one to keep. */
async function fetchMatch(matchId: string, keep = isKept): Promise<MatchSummary | null> {
  const raw = await riot.getMatch(matchId)
  const match = matchSummary.parse(raw)

  if (!(await keep(match))) {
    logger.debug({ matchId, queueId: match.info.queueId }, 'not a game the bot keeps')
    return null
  }

  const { startedAt } = gameTimes(match)
  const extras = match.info.gameDuration >= REMAKE_THRESHOLD_S
    ? await readExtras(matchId, match, startedAt)
    : undefined
  const storedRaw = extras ? { ...(raw as object), ...extras } : raw
  const row = await prisma.match.upsert({
    where: { matchId },
    create: {
      matchId,
      game: 'LOL',
      queueId: match.info.queueId,
      startedAt,
      durationS: match.info.gameDuration,
      raw: storedRaw as Prisma.InputJsonValue,
    },
    // Already stored by a concurrent poll — leave it alone.
    update: {},
    select: { raw: true },
  })
  return matchSummary.parse(row.raw)
}

/**
 * Add one game from before the bot was watching, with everything it earned and
 * not a word in the channel. False when friends did not play it together.
 *
 * Ranked games stay out. Every stat comes from those, and `/link` already
 * decides how far back someone's go.
 */
export async function importGame(matchId: string): Promise<boolean> {
  const match = await fetchMatch(matchId, async (found) => !isRankedQueue(found.info.queueId) && isKept(found))
  if (match) await processGame(matchId, match, { post: false, catchingUp: true })
  return match !== null
}

async function storedMatch(matchId: string): Promise<MatchSummary> {
  const row = await prisma.match.findUniqueOrThrow({ where: { matchId }, select: { raw: true } })
  return matchSummary.parse(row.raw)
}

/** A game is invisible until it ends, so "recently played" is measured from the end. */
function gameTimes(match: MatchSummary): { readonly startedAt: Date; readonly endedAt: Date } {
  const startedAt = new Date(match.info.gameStartTimestamp ?? match.info.gameCreation)
  return { startedAt, endedAt: new Date(startedAt.getTime() + match.info.gameDuration * 1_000) }
}

/** Score a stored match, build its squad games and alerts, and mark who played. */
async function processGame(
  matchId: string,
  match: MatchSummary,
  options: { readonly post: boolean; readonly catchingUp: boolean },
): Promise<{ readonly fresh: boolean }> {
  const { startedAt, endedAt } = gameTimes(match)

  const scored = await recordPerformances(matchId, match)
  if (scored > 0) {
    logger.debug({ matchId, scored }, 'scored linked players')
    // Written before the report goes out, because the report shows the cards it earned.
    // It can only be posted once, so a card that would not save must not cost it.
    const earned = await recordEarned(matchId, match, options).catch((error: unknown): Earned[] => {
      logger.error({ error, matchId }, 'what this game earned was not saved; a rescore will')
      return []
    })
    await processMatch(matchId, match, { post: options.post })
    await announce(matchId, match, earned, options)
  }

  // Everyone linked who played in this game becomes Active, not just whoever
  // we happened to poll. That is how the whole squad speeds up together.
  await prisma.player.updateMany({
    where: {
      puuid: { in: match.info.participants.map((participant) => participant.puuid) },
      OR: [{ lastMatchAt: null }, { lastMatchAt: { lt: endedAt } }],
    },
    data: { lastMatchAt: endedAt, nextPollAt: new Date() },
  })

  return { fresh: isFreshEnoughToPost(startedAt) }
}

/** A game ended in the last hour polls every 2 minutes; otherwise every 5. */
async function scheduleNextPoll(puuid: string, historyCheckedAt: Date | null): Promise<Date> {
  const player = await prisma.player.findUnique({
    where: { puuid },
    select: { lastMatchAt: true },
  })

  const now = Date.now()
  const nextPollAt = new Date(now + pollIntervalFor(player?.lastMatchAt ?? null, now))

  await prisma.player.update({
    where: { puuid },
    data: { nextPollAt, ...(historyCheckedAt ? { historyCheckedAt } : {}) },
  })
  return nextPollAt
}
