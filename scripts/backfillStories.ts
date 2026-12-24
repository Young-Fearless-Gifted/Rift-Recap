/**
 * Read how every stored game went from its timeline: the gold lead, the kills
 * and what was taken. New games have it from the start. This is for the ones
 * stored before the bot kept it, at one Riot request each, posting nothing.
 *
 * Follow it with `moments:backfill`, because a comeback can only be seen here.
 */
import type { Prisma } from '../src/generated/client.ts'
import { prisma } from '../src/db.ts'
import { logger } from '../src/logger.ts'
import { REMAKE_THRESHOLD_S } from '../src/matches/scoreLeague.ts'
import { storyOf } from '../src/matches/story.ts'
import { riot } from '../src/riot/riot.ts'
import { matchSummary } from '../src/riot/schemas.ts'

const matches = await prisma.match.findMany({
  where: { game: 'LOL', durationS: { gte: REMAKE_THRESHOLD_S } },
  orderBy: { startedAt: 'desc' },
  select: { matchId: true, raw: true },
})

let written = 0
let missed = 0
for (const { matchId, raw } of matches) {
  const match = matchSummary.safeParse(raw)
  if (!match.success || match.data.riftRecapStory) continue
  try {
    const riftRecapStory = storyOf(match.data, await riot.getMatchTimeline(matchId))
    if (!riftRecapStory) continue
    await prisma.match.update({
      where: { matchId },
      data: { raw: { ...(raw as object), riftRecapStory } as unknown as Prisma.InputJsonValue },
    })
    written += 1
  } catch (error) {
    missed += 1
    logger.warn({ error, matchId }, 'timeline unavailable; run this again to retry it')
  }
}
logger.info({ matches: matches.length, written, missed }, 'stories written; nothing was posted')
await prisma.$disconnect()
