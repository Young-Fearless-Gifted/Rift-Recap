/**
 * Print the ROLE_BASELINES table from every stored game.
 *
 * A baseline is three knots — the 25th, 50th and 75th percentile of the
 * lobby percentiles a player in that role reaches
 * on that stat, with no regard to how well they played. Supports sit near
 * 0.93 on vision and near 0.06 on CS simply by being supports. Scoring the
 * raw percentile therefore scores the role, not the game, which is what
 * pushed supports a point and a half clear of top laners.
 *
 * `scoreLeague.ts` holds the table as constants rather than computing it per
 * run: a score has to mean the same thing today as last week, and a table
 * that drifts with the dataset would silently re-rate old games. Re-run this
 * when there is markedly more data, paste the output in, then `npm run
 * rescore`.
 */
import { prisma } from '../src/db.ts'
import { matchSummary } from '../src/riot/schemas.ts'
import {
  REMAKE_THRESHOLD_S,
  SCORED_STATS,
  lobbyStats,
  parseRole,
  percentileOf,
  type Role,
  type ScoredStat,
} from '../src/matches/scoreLeague.ts'

const ROLES: readonly Role[] = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY']

const samples = new Map<string, number[]>()
let lobbies = 0

for (const row of await prisma.match.findMany({ select: { raw: true } })) {
  const parsed = matchSummary.safeParse(row.raw)
  if (!parsed.success || parsed.data.info.gameDuration < REMAKE_THRESHOLD_S) continue
  lobbies += 1

  const stats = lobbyStats(parsed.data)
  const columns = {} as Record<ScoredStat, number[]>
  for (const stat of SCORED_STATS) columns[stat] = [...stats.values()].map((line) => line[stat])

  for (const participant of parsed.data.info.participants) {
    const role = parseRole(participant.teamPosition)
    const line = stats.get(participant.puuid)
    if (!role || !line) continue

    for (const stat of SCORED_STATS) {
      const key = `${role}|${stat}`
      const bucket = samples.get(key) ?? []
      bucket.push(percentileOf(line[stat], columns[stat]))
      samples.set(key, bucket)
    }
  }
}

/**
 * Quartiles, not the mean.
 *
 * `againstRole` bends a percentile through these, so they have to be
 * positions in the role's own distribution. The mean is neither: using it
 * left top laners exactly where they started, because their distributions
 * are skewed and most of them sat below their own average. Three knots
 * rather than one because the distributions are also *compressed* — nearly
 * every support is at the top of the lobby for vision, so the median alone
 * still left them a half point clear of everyone else.
 */
const quartiles = (values: readonly number[]): [number, number, number] => {
  if (values.length === 0) return [0.25, 0.5, 0.75]
  const sorted = [...values].sort((a, b) => a - b)

  const at = (q: number): number => {
    const i = (sorted.length - 1) * q
    const lo = Math.floor(i)
    const hi = Math.ceil(i)
    return (sorted[lo] ?? 0) + ((sorted[hi] ?? 0) - (sorted[lo] ?? 0)) * (i - lo)
  }
  return [at(0.25), at(0.5), at(0.75)]
}

console.log(`// Measured from ${lobbies} lobbies (${lobbies * 2} players per role).`)
console.log('export const ROLE_BASELINES: Record<ScoredStat, Record<Role, Knots>> = {')
for (const stat of SCORED_STATS) {
  console.log(`  ${stat}: {`)
  for (const role of ROLES) {
    const [q1, q2, q3] = quartiles(samples.get(`${role}|${stat}`) ?? [])
    console.log(`    ${role}: [${q1.toFixed(2)}, ${q2.toFixed(2)}, ${q3.toFixed(2)}],`)
  }
  console.log('  },')
}
console.log('}')

await prisma.$disconnect()
