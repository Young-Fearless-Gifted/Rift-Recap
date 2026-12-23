/**
 * Weekly awards. Awards only — there is no worst-of list.
 *
 * Computed over the last 7 days from `performances`, `rank_snapshots` and
 * `squad_games`. An award with no positive candidate is left out of the post
 * entirely rather than handed to whoever did least badly.
 */
import { prisma } from '../db.ts'
import { logger } from '../logger.ts'
import { RANKED_GAME } from '../matches/squad.ts'
import { longestWinStreak } from './alertRules.ts'
import { withBoardButton } from '../discord/boardLink.ts'
import { post } from '../discord/poster.ts'
import { renderWeeklyAwards } from '../discord/render/index.ts'
import {
  AWARD_EMOJI,
  AWARD_LABELS,
  awardsDue,
  bestEntry,
  improvement,
  lpClimb,
  type Award,
  type AwardKey,
} from './awardRules.ts'
import { duoRecordsFrom, favourite, rankDuos, type SquadAppearance } from './duoRules.ts'
import { RANKED_QUEUES } from './rank.ts'
import { WEEK_MS, weeklySpotlight } from './season.ts'
import { gameContribution } from '../discord/render/tokens.ts'

export { AWARD_LABELS, type Award, type AwardKey }

export { WEEK_MS }

/**
 * Work out this server's awards for the window ending at `now`.
 *
 * Every query is scoped to the server's own linked players, so a stranger in a
 * lobby can never win an award.
 */
export async function weeklyAwards(guildId: string, now: number = Date.now()): Promise<Award[]> {
  const until = new Date(now)
  const since = new Date(now - WEEK_MS)
  const previousSince = new Date(now - 2 * WEEK_MS)

  const members = await prisma.guildMember.findMany({ where: { guildId }, select: { puuid: true } })
  const puuids = members.map((member) => member.puuid)
  if (puuids.length === 0) return []

  const names = new Map(
    (
      await prisma.player.findMany({
        where: { puuid: { in: puuids } },
        select: { puuid: true, gameName: true },
      })
    ).map((player) => [player.puuid, player.gameName]),
  )
  const nameOf = (puuid: string): string => names.get(puuid) ?? 'Someone'

  const thisWeek = await prisma.performance.findMany({
    where: { puuid: { in: puuids }, match: { ...RANKED_GAME, startedAt: { gte: since, lte: until } } },
    orderBy: { match: { startedAt: 'asc' } },
    select: { puuid: true, score: true, isMvp: true, win: true, champion: true },
  })

  const awards: Award[] = []

  // Per-player tallies for the week.
  // Champion counts ride along so an award can carry the portrait it was won on.
  const tallies = new Map<string, {
    games: number
    total: number
    mvps: number
    results: boolean[]
    champions: Map<string, number>
    mvpChampions: Map<string, number>
  }>()
  for (const row of thisWeek) {
    const tally = tallies.get(row.puuid) ?? {
      games: 0,
      total: 0,
      mvps: 0,
      results: [] as boolean[],
      champions: new Map<string, number>(),
      mvpChampions: new Map<string, number>(),
    }
    tally.games += 1
    tally.total += row.score
    tally.champions.set(row.champion, (tally.champions.get(row.champion) ?? 0) + 1)
    if (row.isMvp) {
      tally.mvps += 1
      tally.mvpChampions.set(row.champion, (tally.mvpChampions.get(row.champion) ?? 0) + 1)
    }
    tally.results.push(row.win)
    tallies.set(row.puuid, tally)
  }
  const entries = [...tallies].map(([puuid, tally]) => ({ puuid, ...tally }))

  const portrait = (counts: ReadonlyMap<string, number>): { champion?: string } => {
    const champion = favourite(counts)
    return champion ? { champion } : {}
  }

  const mostMvps = bestEntry(entries, (entry) => entry.mvps)
  if (mostMvps) {
    awards.push({
      key: 'MOST_MVPS',
      subject: nameOf(mostMvps.puuid),
      value: `${mostMvps.mvps} MVP${mostMvps.mvps === 1 ? '' : 's'}`,
      ...portrait(mostMvps.mvpChampions),
    })
  }

  const bestGame = await weeklySpotlight(guildId, now)
  if (bestGame) {
    const contribution = gameContribution(bestGame)
    awards.unshift({
      key: 'BEST_SINGLE_GAME',
      subject: bestGame.gameName,
      value: `${bestGame.score.toFixed(1)}/10 on ${bestGame.champion}${contribution ? ` · ${contribution}` : ''}`,
      champion: bestGame.champion,
    })
  }

  const bestStreak = bestEntry(entries, (entry) => longestWinStreak(entry.results))
  if (bestStreak) {
    awards.push({
      key: 'LONGEST_WIN_STREAK',
      subject: nameOf(bestStreak.puuid),
      value: `${longestWinStreak(bestStreak.results)} in a row`,
      ...portrait(bestStreak.champions),
    })
  }

  // Biggest climb: compare each player's first and last snapshot in the window.
  const climbs: { puuid: string; climb: number; queue: string }[] = []
  for (const puuid of puuids) {
    for (const queue of RANKED_QUEUES) {
      const window = await prisma.rankSnapshot.findMany({
        where: { puuid, queue, capturedAt: { gte: since, lte: until } },
        orderBy: { capturedAt: 'asc' },
        select: { tier: true, division: true, lp: true },
      })
      const first = window[0]
      const last = window[window.length - 1]
      if (!first || !last || window.length < 2) continue

      const climb = lpClimb({
        first: { position: { tier: first.tier, division: first.division }, lp: first.lp },
        last: { position: { tier: last.tier, division: last.division }, lp: last.lp },
      })
      if (climb !== null) climbs.push({ puuid, climb, queue })
    }
  }
  const biggestClimb = bestEntry(climbs, (entry) => entry.climb)
  if (biggestClimb) {
    awards.push({
      key: 'BIGGEST_LP_CLIMB',
      subject: nameOf(biggestClimb.puuid),
      value: `+${biggestClimb.climb} LP`,
    })
  }

  // Most improved: this week's average against the week before it.
  const previousWeek = await prisma.performance.findMany({
    where: {
      puuid: { in: puuids },
      match: { ...RANKED_GAME, startedAt: { gte: previousSince, lt: since } },
    },
    select: { puuid: true, score: true },
  })
  const previousTallies = new Map<string, { games: number; total: number }>()
  for (const row of previousWeek) {
    const tally = previousTallies.get(row.puuid) ?? { games: 0, total: 0 }
    tally.games += 1
    tally.total += row.score
    previousTallies.set(row.puuid, tally)
  }

  const improvements = entries.flatMap((entry) => {
    const previous = previousTallies.get(entry.puuid)
    if (!previous) return []

    const delta = improvement(
      { games: previous.games, avgScore: previous.total / previous.games },
      { games: entry.games, avgScore: entry.total / entry.games },
    )
    return delta === null ? [] : [{ puuid: entry.puuid, delta }]
  })
  const mostImproved = bestEntry(improvements, (entry) => entry.delta)
  if (mostImproved) {
    awards.push({
      key: 'MOST_IMPROVED',
      subject: nameOf(mostImproved.puuid),
      value: `+${mostImproved.delta.toFixed(1)} on last week`,
    })
  }

  // Duo of the Week: the best pair record inside the window.
  const squadGames = await prisma.squadGame.findMany({
    where: { guildId, match: { ...RANKED_GAME, startedAt: { gte: since, lte: until } } },
    select: { matchId: true, teamId: true, isFullSquad: true },
  })
  if (squadGames.length > 0) {
    const performances = await prisma.performance.findMany({
      where: { matchId: { in: squadGames.map((game) => game.matchId) }, puuid: { in: puuids } },
      select: { matchId: true, puuid: true, teamId: true, win: true, score: true, champion: true },
    })
    const squadByMatch = new Map(squadGames.map((game) => [game.matchId, game]))

    const appearances: SquadAppearance[] = performances.flatMap((performance) => {
      const squadGame = squadByMatch.get(performance.matchId)
      if (!squadGame || squadGame.teamId !== performance.teamId) return []
      return [
        {
          matchId: performance.matchId,
          puuid: performance.puuid,
          win: performance.win,
          score: performance.score,
          isFullSquad: squadGame.isFullSquad,
          champion: performance.champion,
        },
      ]
    })

    // Only a pair with a winning-or-even week can take it — the same cut /duo uses.
    const duo = rankDuos(duoRecordsFrom(appearances).filter((pair) => pair.wins >= pair.losses))[0]
    if (duo) {
      awards.push({
        key: 'DUO_OF_THE_WEEK',
        subject: `${nameOf(duo.puuids[0])} + ${nameOf(duo.puuids[1])}`,
        value: `${duo.wins}W ${duo.losses}L together`,
      })
    }
  }

  logger.debug({ guildId, awards: awards.length }, 'weekly awards computed')
  return awards
}

/**
 * Post the weekly awards for every server that is due them.
 *
 * `awardsPostedAt` is written before the post, so a crash between the two costs
 * a week's awards rather than double-posting into a channel other people read.
 * Returns how many servers were posted to.
 */
export async function postWeeklyAwards(now: number = Date.now()): Promise<number> {
  const guilds = await prisma.guild.findMany({
    select: { id: true, reportChannelId: true, awardsPostedAt: true },
  })

  let posted = 0

  for (const guild of guilds) {
    if (!awardsDue(new Date(now), guild.awardsPostedAt)) continue

    const awards = await weeklyAwards(guild.id, now)

    await prisma.guild.update({
      where: { id: guild.id },
      data: { awardsPostedAt: new Date(now) },
    })

    // A quiet week earns no post at all, rather than an empty awards embed.
    if (awards.length === 0 || !guild.reportChannelId) continue

    const view = {
      since: new Date(now - WEEK_MS),
      until: new Date(now),
      rows: awards.map((award) => ({
        emoji: AWARD_EMOJI[award.key],
        label: AWARD_LABELS[award.key],
        subject: award.subject,
        value: award.value,
        champion: award.champion,
      })),
    }

    const awardsPost = await withBoardButton(guild.id, 'week', await renderWeeklyAwards(view))
    if (await post(guild.reportChannelId, awardsPost)) posted += 1
    logger.info({ guildId: guild.id, awards: awards.length }, 'weekly awards posted')
  }

  return posted
}
