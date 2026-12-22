/**
 * Rank snapshots and promotions.
 *
 * The only Riot call outside `/link` and the poller's match fetching, and it is
 * deliberately rare: a rank only moves when someone plays, so this runs after a
 * player's new ranked game is ingested rather than on every poll tick.
 */
import { prisma } from '../db.ts'
import { logger } from '../logger.ts'
import { riot } from '../riot/riot.ts'
import { isPromotion, type RankPosition } from './alertRules.ts'

/** Riot's queueType values for the queues this bot tracks. */
export const RANKED_QUEUES = [
  'RANKED_SOLO_5x5',
  'RANKED_FLEX_SR',
  'RANKED_PREMADE_5x5',
] as const

export const QUEUE_LABELS: Record<string, string> = {
  RANKED_SOLO_5x5: 'Ranked Solo/Duo',
  RANKED_FLEX_SR: 'Ranked Flex',
  RANKED_PREMADE_5x5: 'Ranked 5s',
}

export interface Promotion {
  readonly puuid: string
  readonly queue: string
  readonly from: RankPosition
  readonly to: RankPosition
  readonly lp: number
}

/**
 * Refresh the rank of every tracked player in a list, announcing nothing.
 *
 * For games recovered after an outage: a rank is only ever the current one, so
 * one read covers however many old games there were.
 */
export async function refreshRanksOf(puuids: readonly string[]): Promise<void> {
  const linked = await prisma.guildMember.findMany({
    where: { puuid: { in: [...puuids] } },
    distinct: ['puuid'],
    select: { puuid: true },
  })
  for (const { puuid } of linked) {
    try {
      await refreshRank(puuid)
    } catch (error) {
      logger.warn({ error, puuid }, 'rank refresh failed')
    }
  }
}

/**
 * Store this player's current rank in each tracked queue and report any climb.
 *
 * Costs one `na1` request. A demotion is written to `rank_snapshots` like any
 * other change but is never returned, because there is nothing here that could
 * post it.
 */
export async function refreshRank(puuid: string): Promise<Promotion[]> {
  const entries = (await riot.getLeagueEntries(puuid)).filter((entry) =>
    (RANKED_QUEUES as readonly string[]).includes(entry.queueType),
  )

  const promotions: Promotion[] = []

  for (const entry of entries) {
    const previous = await prisma.rankSnapshot.findFirst({
      where: { puuid, queue: entry.queueType },
      orderBy: { capturedAt: 'desc' },
      select: { tier: true, division: true, lp: true },
    })

    const after: RankPosition = { tier: entry.tier, division: entry.rank }
    const before: RankPosition | null = previous
      ? { tier: previous.tier, division: previous.division }
      : null

    const unchanged =
      previous !== null &&
      previous.tier === entry.tier &&
      previous.division === entry.rank &&
      previous.lp === entry.leaguePoints

    if (!unchanged) {
      await prisma.rankSnapshot.create({
        data: {
          puuid,
          queue: entry.queueType,
          tier: entry.tier,
          division: entry.rank,
          lp: entry.leaguePoints,
        },
      })
    }

    if (isPromotion(before, after) && before) {
      promotions.push({
        puuid,
        queue: entry.queueType,
        from: before,
        to: after,
        lp: entry.leaguePoints,
      })
    }
  }

  logger.debug({ puuid, queues: entries.length, promotions: promotions.length }, 'rank refreshed')
  return promotions
}
