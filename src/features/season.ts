/**
 * Tracked ranked totals and the game of the week, for the page and the awards.
 *
 * Postgres only, and scoped to one server's linked players.
 */
import { prisma } from '../db.ts'
import { RANKED_GAME } from '../matches/squad.ts'
import { rankLabel } from './alertRules.ts'
import { cardDetails, mainRole, type CardDetails, type CardGame } from './profileRules.ts'

export const WEEK_MS = 7 * 24 * 60 * 60 * 1000

export interface SeasonStat {
  readonly puuid: string
  readonly gameName: string
  readonly games: number
  readonly wins: number
  readonly mvps: number
  /** Most-played champion across tracked games — the face for their row. */
  readonly topChampion: string | null
  /** Their second and third most-played champions, for the small icons. */
  readonly nextChampions: readonly string[]
  readonly mainRole: string | null
  /** Newest Ranked Solo/Duo snapshot, e.g. "Platinum II". */
  readonly soloRank: string | null
}

/** Every linked player's tracked ranked totals for this server. */
export async function seasonStats(guildId: string): Promise<SeasonStat[]> {
  const members = await prisma.guildMember.findMany({ where: { guildId }, select: { puuid: true } })
  const puuids = members.map((member) => member.puuid)
  if (puuids.length === 0) return []

  const performances = await prisma.performance.findMany({
    where: { puuid: { in: puuids }, match: RANKED_GAME },
    select: {
      puuid: true,
      win: true,
      isMvp: true,
      champion: true,
      role: true,
      player: { select: { gameName: true } },
    },
  })
  const soloSnapshots = await prisma.rankSnapshot.findMany({
    where: { puuid: { in: puuids }, queue: 'RANKED_SOLO_5x5' },
    orderBy: { capturedAt: 'desc' },
    distinct: ['puuid'],
    select: { puuid: true, tier: true, division: true },
  })
  const soloRank = new Map(soloSnapshots.map((snapshot) => [snapshot.puuid, rankLabel(snapshot)]))

  const tallies = new Map<
    string,
    {
      gameName: string
      games: number
      wins: number
      mvps: number
      champions: Map<string, number>
      roles: (string | null)[]
    }
  >()
  for (const performance of performances) {
    const tally =
      tallies.get(performance.puuid) ??
      {
        gameName: performance.player.gameName,
        games: 0,
        wins: 0,
        mvps: 0,
        champions: new Map<string, number>(),
        roles: [],
      }

    tally.games += 1
    if (performance.win) tally.wins += 1
    if (performance.isMvp) tally.mvps += 1
    tally.champions.set(
      performance.champion,
      (tally.champions.get(performance.champion) ?? 0) + 1,
    )
    tally.roles.push(performance.role)
    tallies.set(performance.puuid, tally)
  }

  return [...tallies].map(([puuid, tally]) => ({
    puuid,
    gameName: tally.gameName,
    games: tally.games,
    wins: tally.wins,
    mvps: tally.mvps,
    topChampion: mostPlayed(tally.champions),
    nextChampions: [...tally.champions]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([champion]) => champion)
      .filter((champion) => champion !== mostPlayed(tally.champions))
      .slice(0, 2),
    mainRole: mainRole(tally.roles),
    soloRank: soloRank.get(puuid) ?? null,
  }))
}

/** The back of every linked player's card on the web page, keyed by puuid. */
export async function cardDetailsOf(guildId: string): Promise<ReadonlyMap<string, CardDetails>> {
  const [performances, milestones] = await Promise.all([
    prisma.performance.findMany({
      where: { player: { memberships: { some: { guildId } } }, match: RANKED_GAME },
      select: {
        puuid: true, champion: true, win: true, kills: true, deaths: true, assists: true,
        score: true, isMvp: true, badge: true, match: { select: { startedAt: true } },
      },
    }),
    prisma.milestone.findMany({ where: { guildId }, select: { puuid: true, key: true, detail: true } }),
  ])

  const games = new Map<string, CardGame[]>()
  for (const { puuid, match, ...game } of performances) {
    games.set(puuid, [...(games.get(puuid) ?? []), { ...game, startedAt: match.startedAt }])
  }
  return new Map([...games].map(([puuid, played]) => [
    puuid, cardDetails(played, milestones.filter((milestone) => milestone.puuid === puuid)),
  ]))
}

/** The champion played most. Ties go to whichever name sorts first, for stability. */
function mostPlayed(champions: ReadonlyMap<string, number>): string | null {
  let best: string | null = null
  let bestGames = 0

  for (const [champion, games] of champions) {
    if (games > bestGames || (games === bestGames && best !== null && champion < best)) {
      best = champion
      bestGames = games
    }
  }
  return best
}

/** One completed game by a currently linked player in the last seven days. */
export async function weeklySpotlight(guildId: string, now = Date.now()) {
  const game = await prisma.performance.findFirst({
    where: {
      player: { memberships: { some: { guildId } } },
      score: { gt: 0 },
      match: { ...RANKED_GAME, startedAt: { gte: new Date(now - WEEK_MS), lte: new Date(now) } },
    },
    orderBy: [{ score: 'desc' }, { match: { startedAt: 'desc' } }, { puuid: 'asc' }, { matchId: 'asc' }],
    select: {
      matchId: true, puuid: true,
      champion: true, role: true, score: true, kills: true, assists: true,
      visionScore: true, objectiveTakedowns: true,
      player: { select: { gameName: true } },
      match: { select: { queueId: true, startedAt: true } },
    },
  })
  if (!game) return null
  const { player, match, ...stats } = game
  return { ...stats, ...match, gameName: player.gameName }
}
