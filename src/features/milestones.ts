/**
 * Personal milestones.
 *
 * Each one fires exactly once: the row is written before the caller announces
 * it, and `milestones` has a unique constraint on (guild, player, key, detail)
 * to back that up even if two processes race.
 */
import { prisma } from '../db.ts'
import {
  MILESTONE_LABELS,
  milestonesReached,
  type MilestoneKey,
  type MilestoneHit,
} from './alertRules.ts'

export { MILESTONE_LABELS, type MilestoneKey }

export interface ReachedMilestone extends MilestoneHit {
  readonly puuid: string
}

/**
 * Persist and return the milestones this match reached for this server's
 * players. Anything already recorded is skipped, so re-processing announces
 * nothing.
 */
export async function checkMilestones(
  guildId: string,
  matchId: string,
): Promise<ReachedMilestone[]> {
  const members = await prisma.guildMember.findMany({ where: { guildId }, select: { puuid: true } })
  const puuids = members.map((member) => member.puuid)
  if (puuids.length === 0) return []

  const match = await prisma.match.findUnique({
    where: { matchId },
    select: { startedAt: true },
  })
  if (!match) return []

  const performances = await prisma.performance.findMany({
    where: { matchId, puuid: { in: puuids } },
    select: { puuid: true, champion: true, win: true },
  })

  const reached: ReachedMilestone[] = []

  for (const performance of performances) {
    const [games, mvps, earlierWinsOnChampion] = await Promise.all([
      prisma.performance.count({ where: { puuid: performance.puuid } }),
      prisma.performance.count({ where: { puuid: performance.puuid, isMvp: true } }),
      prisma.performance.count({
        where: {
          puuid: performance.puuid,
          champion: performance.champion,
          win: true,
          match: { startedAt: { lt: match.startedAt } },
        },
      }),
    ])

    const hits = milestonesReached({
      mvps,
      games,
      champion: performance.champion,
      won: performance.win,
      hadWonChampionBefore: earlierWinsOnChampion > 0,
    })

    for (const hit of hits) {
      // createMany + skipDuplicates leans on the unique constraint, so a
      // milestone already announced is silently ignored rather than re-posted.
      const written = await prisma.milestone.createMany({
        data: [{ guildId, puuid: performance.puuid, key: hit.key, detail: hit.detail }],
        skipDuplicates: true,
      })
      if (written.count > 0) reached.push({ ...hit, puuid: performance.puuid })
    }
  }

  return reached
}

export interface MilestoneRow extends MilestoneHit {
  readonly reachedAt: Date
}

/** A player's milestones, for `/profile`. */
export async function milestonesOf(guildId: string, puuid: string): Promise<MilestoneRow[]> {
  const rows = await prisma.milestone.findMany({
    where: { guildId, puuid },
    orderBy: { reachedAt: 'asc' },
    select: { key: true, detail: true, reachedAt: true },
  })

  return rows.map((row) => ({
    key: row.key as MilestoneKey,
    detail: row.detail,
    reachedAt: row.reachedAt,
  }))
}
