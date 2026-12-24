/**
 * Weekly awards. Awards only — there is no worst-of list.
 *
 * Worked out over the last 7 days from what is on record. An award with no
 * positive candidate is left out entirely rather than handed to whoever did
 * least badly. Posting them is `weeklyPosts.ts`, because the site draws them
 * from here and must not load Discord to do it.
 */
import { prisma } from '../db.ts'
import { championName, kda, list, monthDay, proudRecord } from '../discord/render/tokens.ts'
import { RANKED_GAME, stackName } from '../matches/squad.ts'
import { RANKED_QUEUES, longestWinStreak } from './alertRules.ts'
import {
  AWARDS_TIME_ZONE,
  CROWD,
  improvement,
  lpClimb,
  oneEach,
  weekStart,
  type Award,
  type Claim,
  type PersonalAward,
  type WeeklyAwards,
} from './awardRules.ts'
import { duoRecordsFrom, favourite, inLineupOrder, rankDuos } from './duoRules.ts'
import { squadAppearances } from './duo.ts'
import { weeklyGoal } from './goal.ts'
import { MOMENTS } from './momentRules.ts'
import { WEEK_MS } from './season.ts'

/** A pair that played once together has not had a week. */
const MIN_DUO_GAMES = 2

/** Every query is scoped to the server's own linked players, so a stranger in a lobby can never win an award. */
export async function weeklyAwards(guildId: string, now: number = Date.now()): Promise<WeeklyAwards> {
  const until = new Date(now)
  const since = new Date(now - WEEK_MS)
  const window = { gte: since, lte: until }

  const members = await prisma.guildMember.findMany({
    where: { guildId },
    select: { puuid: true, player: { select: { gameName: true } } },
  })
  const puuids = members.map((member) => member.puuid)
  const names = new Map(members.map((member) => [member.puuid, member.player.gameName]))
  const nameOf = (puuid: string): string => names.get(puuid) ?? 'Someone'

  const [thisWeek, lastWeek, ranks, goal, crowd, duo] = await Promise.all([
    prisma.performance.findMany({
      where: { puuid: { in: puuids }, match: { ...RANKED_GAME, startedAt: window } },
      orderBy: [{ match: { startedAt: 'asc' } }, { puuid: 'asc' }],
    }),
    prisma.performance.groupBy({
      by: ['puuid'],
      where: {
        puuid: { in: puuids },
        match: { ...RANKED_GAME, startedAt: { gte: new Date(now - 2 * WEEK_MS), lt: since } },
      },
      _avg: { score: true },
      _count: { _all: true },
    }),
    prisma.rankSnapshot.findMany({
      where: { puuid: { in: puuids }, queue: { in: [...RANKED_QUEUES] }, capturedAt: window },
      orderBy: { capturedAt: 'asc' },
    }),
    // They go out as the week turns, so the goal they close is the one that has just ended.
    weeklyGoal(guildId, new Date(weekStart(until).getTime() - 1)),
    crowdFavorite(guildId, window),
    duoOfTheWeek(guildId, { since, until }, nameOf),
  ])

  const weeks = new Map<string, typeof thisWeek>()
  for (const row of thisWeek) weeks.set(row.puuid, [...(weeks.get(row.puuid) ?? []), row])

  /** One claim each, from everything they did this week. */
  const each = (claim: (rows: typeof thisWeek, puuid: string) => Omit<Claim, 'puuid'>): Claim[] =>
    [...weeks].map(([puuid, rows]) => ({ puuid, ...claim(rows, puuid) }))
  /** The same, from the single game they were best at this in. */
  const bestGame = (
    amount: (row: (typeof thisWeek)[number]) => number,
    say: (row: (typeof thisWeek)[number]) => string,
  ): Claim[] =>
    each((rows) => {
      const best = [...rows].sort((a, b) => amount(b) - amount(a))[0]!
      return { amount: amount(best), value: `${say(best)} on ${championName(best.champion)}`, champion: best.champion }
    })
  const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`
  const faceOf = (rows: readonly { readonly champion: string }[]): { champion?: string } => {
    const counts = new Map<string, number>()
    for (const { champion } of rows) counts.set(champion, (counts.get(champion) ?? 0) + 1)
    const champion = favourite(counts)
    return champion ? { champion } : {}
  }

  const claims: Record<PersonalAward, Claim[]> = {
    BEST_SINGLE_GAME: bestGame((row) => row.score, (row) => `${row.score.toFixed(1)} score, ${kda(row.kills, row.deaths, row.assists)}`),
    MOST_MVPS: each((rows) => {
      const mvps = rows.filter((row) => row.isMvp)
      return { amount: mvps.length, value: count(mvps.length, 'MVP'), ...faceOf(mvps) }
    }),
    BIGGEST_LP_CLIMB: each((rows, puuid) => {
      const climbs = RANKED_QUEUES.map((queue) => {
        const seen = ranks.filter((rank) => rank.puuid === puuid && rank.queue === queue)
        const [first, last] = [seen[0], seen.at(-1)]
        return first && last ? (lpClimb({ first: { position: first, lp: first.lp }, last: { position: last, lp: last.lp } }) ?? 0) : 0
      })
      return { amount: Math.max(...climbs), value: `+${Math.max(...climbs)} LP`, ...faceOf(rows) }
    }),
    LONGEST_WIN_STREAK: each((rows) => {
      const streak = longestWinStreak(rows.map((row) => row.win))
      // One win is not a streak.
      return { amount: streak > 1 ? streak : 0, value: `${streak} wins in a row`, ...faceOf(rows.filter((row) => row.win)) }
    }),
    MOST_IMPROVED: each((rows, puuid) => {
      const before = lastWeek.find((row) => row.puuid === puuid)
      const better = before
        ? improvement(
            { games: before._count._all, avgScore: before._avg.score ?? 0 },
            { games: rows.length, avgScore: rows.reduce((sum, row) => sum + row.score, 0) / rows.length },
          ) ?? 0
        : 0
      return { amount: better, value: `+${better.toFixed(1)} average score`, ...faceOf(rows) }
    }),
    MOST_KILLS: bestGame((row) => row.kills, (row) => count(row.kills, 'kill')),
    MOST_ASSISTS: bestGame((row) => row.assists, (row) => count(row.assists, 'assist')),
    BIGGEST_DAMAGE_SHARE: bestGame((row) => row.damageShare, (row) => `${Math.round(row.damageShare * 100)}% of the damage`),
    HIGHEST_VISION: bestGame((row) => row.visionScore, (row) => `${row.visionScore} vision score`),
    BEST_FARM: bestGame((row) => row.csPerMinute, (row) => `${row.csPerMinute.toFixed(1)} CS a minute`),
    MOST_OBJECTIVES: bestGame((row) => row.objectiveTakedowns, (row) => count(row.objectiveTakedowns, 'objective')),
    MOST_CHAMPIONS: each((rows) => {
      const played = new Set(rows.map((row) => row.champion)).size
      return { amount: played > 1 ? played : 0, value: `${played} different champions`, ...faceOf(rows) }
    }),
    MOST_GAMES: each((rows) => ({ amount: rows.length, value: count(rows.length, 'ranked game'), ...faceOf(rows) })),
  }

  const won = oneEach(claims)
  const winners = new Set(won.map((award) => award.puuid))
  return {
    since,
    until,
    awards: [
      ...won.map(({ key, puuid, value, champion }): Award => ({
        key, subject: nameOf(puuid), value, ...(champion ? { champion } : {}),
      })),
      ...(crowd ? [crowd] : []),
      ...(duo ? [duo] : []),
    ],
    also: [...weeks.keys()].filter((puuid) => !winners.has(puuid)).map(nameOf).sort((a, b) => a.localeCompare(b)),
    goal: goal.wins > 0 ? goal : null,
  }
}

/** The post with the most reactions: a card, or the report on a game friends played together. */
async function crowdFavorite(guildId: string, window: { readonly gte: Date; readonly lte: Date }): Promise<Award | null> {
  const [card, report] = await Promise.all([
    prisma.moment.findFirst({
      where: { guildId, createdAt: window, cheers: { gte: CROWD } },
      orderBy: [{ cheers: 'desc' }, { createdAt: 'asc' }],
      include: {
        player: { select: { gameName: true } },
        match: { select: { performances: { select: { puuid: true, champion: true } } } },
      },
    }),
    prisma.squadGame.findFirst({
      where: { guildId, cheers: { gte: CROWD }, match: { startedAt: window } },
      orderBy: [{ cheers: 'desc' }, { match: { startedAt: 'asc' } }],
      include: {
        match: {
          select: {
            startedAt: true,
            performances: {
              where: { player: { memberships: { some: { guildId } } } },
              select: { puuid: true, role: true, champion: true, teamId: true, isMvp: true, player: { select: { gameName: true } } },
            },
          },
        },
      },
    }),
  ])

  const reactions = (n: number): string => `${n} reactions`
  if (card && card.cheers >= (report?.cheers ?? 0)) {
    const champion = card.match.performances.find((row) => row.puuid === card.puuid)?.champion
    return {
      key: 'CROWD_FAVORITE',
      subject: card.player.gameName,
      value: `${reactions(card.cheers)} for ${MOMENTS[card.kind].title}`,
      ...(champion ? { champion } : {}),
    }
  }
  if (!report) return null
  const squad = inLineupOrder(report.match.performances.filter((row) => row.teamId === report.teamId))
  const face = squad.find((row) => row.isMvp) ?? squad[0]
  return {
    key: 'CROWD_FAVORITE',
    subject: squad.length > 3 ? `The ${stackName(squad.length).toLowerCase()}` : list(squad.map((row) => row.player.gameName)),
    value: `${reactions(report.cheers)} for their game on ${monthDay(report.match.startedAt, AWARDS_TIME_ZONE)}`,
    ...(face ? { champion: face.champion } : {}),
  }
}

/** The best pair record inside the window. */
async function duoOfTheWeek(
  guildId: string,
  window: { readonly since: Date; readonly until: Date },
  nameOf: (puuid: string) => string,
): Promise<Award | null> {
  // Only a pair with a winning-or-even week can take it — the same cut /duo uses.
  const pairs = duoRecordsFrom(await squadAppearances(guildId, window))
    .filter((pair) => pair.games >= MIN_DUO_GAMES && pair.wins >= pair.losses)
  const duo = rankDuos(pairs)[0]
  if (!duo) return null
  const [champion, partner] = duo.combo.champions
  return {
    key: 'DUO_OF_THE_WEEK',
    subject: `${nameOf(duo.puuids[0])} + ${nameOf(duo.puuids[1])}`,
    value: `${proudRecord(duo.wins, duo.losses)} together`,
    champion,
    partner,
  }
}
