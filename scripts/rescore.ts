import { prisma } from '../src/db.ts'
import { logger } from '../src/logger.ts'
import { recordPerformances } from '../src/matches/performances.ts'
import { processMatch } from '../src/matches/processMatch.ts'
import { runAlerts } from '../src/features/alerts.ts'
import { rebuildScoreRecords } from '../src/features/records.ts'
import { matchSummary } from '../src/riot/schemas.ts'
import { REMAKE_THRESHOLD_S, scoreLobby } from '../src/matches/scoreLeague.ts'

/** Compare stored scores and MVPs with the current formula using only reads. */
async function compareScores(): Promise<void> {
  const matches = await prisma.match.findMany({
    where: { game: 'LOL', durationS: { gte: REMAKE_THRESHOLD_S } },
    select: {
      raw: true,
      performances: { select: { puuid: true, teamId: true, score: true, isMvp: true } },
    },
  })

  let games = 0
  let performances = 0
  let totalChange = 0
  let biggestChange = 0
  let priorMvps = 0
  let sameMvp = 0
  const roles = new Map<string, { count: number; totalChange: number }>()
  for (const match of matches) {
    const parsed = matchSummary.safeParse(match.raw)
    if (!parsed.success || match.performances.length === 0) continue
    games++
    const scores = scoreLobby(parsed.data)
    const teams = new Map<number, { puuid: string; score: number; isMvp: boolean }[]>()
    for (const previous of match.performances) {
      const current = scores.get(previous.puuid)
      if (!current) continue
      const change = Math.abs(current.score - previous.score)
      performances++
      totalChange += change
      biggestChange = Math.max(biggestChange, change)
      const role = current.role ?? 'Unknown'
      const totals = roles.get(role) ?? { count: 0, totalChange: 0 }
      totals.count++
      totals.totalChange += change
      roles.set(role, totals)

      const team = teams.get(previous.teamId) ?? []
      team.push({ puuid: previous.puuid, score: current.score, isMvp: previous.isMvp })
      teams.set(previous.teamId, team)
    }
    for (const team of teams.values()) {
      // The highest score among the same set of linked teammates earns MVP.
      const previous = team.find((player) => player.isMvp)
      if (!previous || team.length < 2) continue
      const current = [...team].sort((a, b) => b.score - a.score)[0]
      priorMvps++
      if (current?.puuid === previous.puuid) sameMvp++
    }
  }

  const average = (sum: number, count: number): number | null => count ? sum / count : null
  logger.info({
    games, performances, priorMvps, sameMvp, biggestChange,
    meanAbsoluteChange: average(totalChange, performances),
    byRole: Object.fromEntries([...roles].map(([role, value]) => [
      role, { performances: value.count, meanAbsoluteChange: average(value.totalChange, value.count) },
    ])),
  }, 'stored scores compared with the current formula')
}

/**
 * Recomputes every performances row from matches.raw. This is why the raw JSON
 * is stored: a weight change stays a one-script job, with no Riot calls.
 */
async function main(): Promise<void> {
  if (process.argv.includes('--compare')) return compareScores()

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

  await rebuildScoreRecords()
  logger.info({ matches: matches.length, scored, skipped }, 'rescore complete')
}

main().catch((error: unknown) => {
  logger.error({ error }, 'rescore failed')
  process.exitCode = 1
}).finally(() => prisma.$disconnect())
