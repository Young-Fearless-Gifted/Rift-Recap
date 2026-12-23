/**
 * Hand out the cards every stored game already earned, oldest first, posting
 * nothing. Run it once after a rule for a card is added or loosened, or the
 * next rescore gives them out in the wrong order. Safe to run again.
 */
import { prisma } from '../src/db.ts'
import { checkMoments, recordsHeldBy } from '../src/features/moments.ts'
import { logger } from '../src/logger.ts'
import { matchSummary } from '../src/riot/schemas.ts'

const guilds = await prisma.guild.findMany({ select: { id: true } })
const matches = await prisma.match.findMany({ orderBy: { startedAt: 'asc' }, select: { matchId: true, raw: true } })

for (const guild of guilds) {
  let cards = 0
  for (const row of matches) {
    const match = matchSummary.safeParse(row.raw)
    if (!match.success) continue
    cards += (await checkMoments(guild.id, row.matchId, match.data, await recordsHeldBy(guild.id, row.matchId))).length
  }
  logger.info({ guildId: guild.id, cards }, 'cards handed out; nothing was posted')
}
await prisma.$disconnect()
