/**
 * Write every player's current milestone rows without announcing them.
 *
 * Run this after changing `MILESTONE_LADDERS`. The ladders decide what a
 * player holds, so widening them means every tracked player is instantly
 * owed rows they have already earned — and the next game they play would
 * announce the lot, in every server at once. CLAUDE.md's rule is that
 * anything auto-posted needs a guard against dumping history into Discord;
 * for milestones the guard is this script, run as part of the change.
 *
 * Writing the row is what makes a milestone fire once, so a row written here
 * is a milestone that will never be posted. That is the point.
 */
import { prisma } from '../src/db.ts'
import { logger } from '../src/logger.ts'
import { milestonesReached } from '../src/features/alertRules.ts'
import { RANKED_GAME } from '../src/matches/squad.ts'

const members = await prisma.guildMember.findMany({ select: { guildId: true, puuid: true } })
logger.info({ members: members.length }, 'backfilling milestones')

let written = 0

for (const member of members) {
  const [games, mvps, championsWonOn] = await Promise.all([
    prisma.performance.count({ where: { puuid: member.puuid, match: RANKED_GAME } }),
    prisma.performance.count({ where: { puuid: member.puuid, isMvp: true, match: RANKED_GAME } }),
    prisma.performance
      .groupBy({ by: ['champion'], where: { puuid: member.puuid, win: true, match: RANKED_GAME } })
      .then((rows) => rows.length),
  ])

  const hits = milestonesReached({ games, mvps, championsWonOn })
  if (hits.length === 0) continue

  const result = await prisma.milestone.createMany({
    data: hits.map((hit) => ({
      guildId: member.guildId,
      puuid: member.puuid,
      key: hit.key,
      detail: hit.detail,
    })),
    skipDuplicates: true,
  })

  written += result.count
  logger.info(
    {
      guildId: member.guildId,
      games,
      mvps,
      championsWonOn,
      reached: hits.map((hit) => `${hit.key}:${hit.detail}`),
      written: result.count,
    },
    'player backfilled',
  )
}

logger.info({ written }, 'backfill complete — nothing was posted')
await prisma.$disconnect()
