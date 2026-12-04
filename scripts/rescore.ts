import { prisma } from '../src/db.ts'
import { logger } from '../src/logger.ts'
import { recordPerformances } from '../src/matches/performances.ts'
import { processMatch } from '../src/matches/processMatch.ts'
import { runAlerts } from '../src/features/alerts.ts'
import { matchSummary } from '../src/riot/schemas.ts'

/**
 * Recomputes every performances row from matches.raw. This is why the raw JSON
 * is stored: a weight change stays a one-script job, with no Riot calls.
 */
async function main(): Promise<void> {
  const matches = await prisma.match.findMany({
    select: { matchId: true, raw: true },
    orderBy: { startedAt: 'asc' },
  })

  let scored = 0
  let skipped = 0

  for (const row of matches) {
    const parsed = matchSummary.safeParse(row.raw)
    if (!parsed.success) {
      logger.warn({ matchId: row.matchId }, 'raw payload no longer matches the schema')
      skipped++
      continue
    }

    const written = await recordPerformances(row.matchId, parsed.data)
    if (written > 0) {
      await processMatch(row.matchId, parsed.data, { post: false })
      await runAlerts(row.matchId, parsed.data, { post: false })
      scored++
    } else {
      skipped++
    }
  }

  logger.info({ matches: matches.length, scored, skipped }, 'rescore complete')
  await prisma.$disconnect()
}

main().catch((error: unknown) => {
  logger.error({ error }, 'rescore failed')
  process.exit(1)
})
