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
import { RANKED_QUEUES, isNewPeak, seasonBest, type RankPosition, type SeasonRank } from './alertRules.ts'

export interface Promotion {
  readonly puuid: string
  readonly queue: string
  /** The best they had been before this. A drop in between is nobody's business. */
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
 * Store this player's current rank in each tracked queue and report any rank
 * they had not reached before.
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
    const history = await prisma.rankSnapshot.findMany({
      where: { puuid, queue: entry.queueType },
      orderBy: { capturedAt: 'asc' },
      select: { tier: true, division: true, lp: true, seasonGames: true },
    })
    const previous = history.at(-1)
    const seasonGames = entry.wins !== undefined && entry.losses !== undefined ? entry.wins + entry.losses : null
    const after: SeasonRank = { tier: entry.tier, division: entry.rank, seasonGames }

    const unchanged =
      previous !== undefined &&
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
          seasonGames,
        },
      })
    }

    const best = seasonBest(history)
    if (best && isNewPeak(history, after)) {
      promotions.push({
        puuid,
        queue: entry.queueType,
        from: { tier: best.tier, division: best.division },
        to: { tier: after.tier, division: after.division },
        lp: entry.leaguePoints,
      })
    }
  }

  logger.debug({ puuid, queues: entries.length, promotions: promotions.length }, 'rank refreshed')
  return promotions
}
