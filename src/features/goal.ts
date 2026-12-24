/**
 * The weekly goal: wins with at least one friend on the team, whatever the mode.
 *
 * It belongs to the whole server, runs from one Sunday's awards to the next, and
 * is worked out from the games on record, so there is nothing to store.
 */
import { prisma } from '../db.ts'
import { goalAfter, weekStart, type WeeklyGoal } from './awardRules.ts'

/** Games this server won together in a window. */
async function winsTogether(guildId: string, from: Date, to: Date): Promise<number> {
  const games = await prisma.squadGame.findMany({
    where: { guildId, match: { startedAt: { gte: from, lt: to } } },
    select: { teamId: true, match: { select: { performances: { select: { teamId: true, win: true } } } } },
  })
  return games.filter((game) => game.match.performances.some((row) => row.teamId === game.teamId && row.win)).length
}

export async function weeklyGoal(guildId: string, now = new Date()): Promise<WeeklyGoal> {
  const start = weekStart(now)
  const [wins, lastWeek] = await Promise.all([
    winsTogether(guildId, start, now),
    winsTogether(guildId, weekStart(start), start),
  ])
  return { wins, target: goalAfter(lastWeek) }
}
