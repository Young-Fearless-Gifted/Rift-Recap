/**
 * Catch a newly linked player up on everything we can work out about them.
 *
 * `/link` used to write three rows and wait for the next game. That left a
 * new member with an empty `/profile`, no rank, and no claim on any server
 * record until they happened to play — even when their history would have
 * put them straight onto the board.
 *
 * Everything here is silent. The games involved are days old, and CLAUDE.md's
 * rule is that anything auto-posted needs a freshness guard or it dumps
 * history into a channel other people read. Records and milestones are still
 * *written*, which is what makes them never fire again — so a player can be
 * given their history without the channel hearing about it.
 *
 * `/link` is one of the two things allowed to call Riot, which is what makes
 * the match-history half of this legal at all.
 */
import { prisma } from '../db.ts'
import { logger } from '../logger.ts'
import { runAlerts } from '../features/alerts.ts'
import { checkMilestones } from '../features/milestones.ts'
import { checkMoments, recordsHeldBy } from '../features/moments.ts'
import { checkRecords } from '../features/records.ts'
import { refreshRank } from '../features/rank.ts'
import { matchSummary } from '../riot/schemas.ts'
import { BACKFILL_FETCH_COUNT, pollPlayer } from './ingest.ts'
import { recordPerformances } from './performances.ts'
import { processMatch } from './processMatch.ts'

export interface BackfillResult {
  /** Matches newly fetched from Riot and stored. */
  readonly stored: number
  /** Games in this server's history the player now has a scored row in. */
  readonly scored: number
  readonly records: number
  readonly milestones: number
  /** Moment cards in their binder. */
  readonly cards: number
  readonly rankFound: boolean
}

export async function backfillPlayer(guildId: string, puuid: string): Promise<BackfillResult> {
  let stored = 0

  // 1. Their recent ranked games, from Riot. Nothing is announced.
  try {
    const result = await pollPlayer(puuid, { latest: BACKFILL_FETCH_COUNT, post: false })
    stored = result.newMatchIds.length
  } catch (error) {
    // A rate limit or a Riot hiccup must not cost them the link itself.
    logger.warn({ error, puuid }, 'match history backfill failed')
  }

  // 2. Their rank, so `/profile` has something in it immediately. A first
  //    snapshot can never read as a promotion, so this announces nothing.
  let rankFound = false
  try {
    await refreshRank(puuid)
    rankFound =
      (await prisma.rankSnapshot.count({ where: { puuid } })) > 0
  } catch (error) {
    logger.warn({ error, puuid }, 'rank backfill failed')
  }

  // 3. Score every stored game they appear in, then replay this server's
  //    records and milestones over their whole history.
  //
  //    Postgres only, no Riot: the player may already have performances from
  //    a server they linked in earlier, and those count here too. Replaying
  //    in match order is what lets `beatsRecord` arrive at the real best
  //    rather than whichever game happened to be processed first.
  const appearances = await prisma.performance.findMany({
    where: { puuid },
    orderBy: { match: { startedAt: 'asc' } },
    select: { matchId: true },
  })

  let scored = 0
  let records = 0
  let milestones = 0

  for (const { matchId } of appearances) {
    const row = await prisma.match.findUnique({ where: { matchId }, select: { raw: true } })
    const parsed = row ? matchSummary.safeParse(row.raw) : null
    if (!parsed?.success) continue

    await recordPerformances(matchId, parsed.data)
    await processMatch(matchId, parsed.data, { post: false })
    await runAlerts(matchId, parsed.data, { post: false })
    scored += 1

    records += (await checkRecords(guildId, matchId)).length
    milestones += (await checkMilestones(guildId, matchId)).length
  }

  // 4. Their cards, once every record is settled: which old game made history
  //    is only known at the end.
  for (const { matchId } of appearances) {
    const row = await prisma.match.findUnique({ where: { matchId }, select: { raw: true } })
    const parsed = row ? matchSummary.safeParse(row.raw) : null
    if (parsed?.success) await checkMoments(guildId, matchId, parsed.data, await recordsHeldBy(guildId, matchId))
  }
  const cards = await prisma.moment.count({ where: { guildId, puuid } })

  logger.info(
    { guildId, puuid, stored, scored, records, milestones, rankFound },
    'player backfilled on link',
  )
  return { stored, scored, records, milestones, cards, rankFound }
}
