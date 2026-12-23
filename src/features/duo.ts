/**
 * Duo synergy and Full Squad stats — the database half.
 *
 * Reads Postgres only; the poller and `/link` are still the only things that
 * call Riot. The arithmetic lives in `duoRules.ts` so it can be tested.
 */
import { prisma } from '../db.ts'
import type { StackView } from '../discord/embeds.ts'
import { discordUrl, kda } from '../discord/render/tokens.ts'
import { RANKED_GAME } from '../matches/squad.ts'
import { matchSummary } from '../riot/schemas.ts'
import { WEEK_MS } from './season.ts'
import {
  MIN_LINEUP_GAMES,
  crownedDuo,
  duoBetween,
  duoRecordsFrom,
  featuredLineupGame,
  mostPlayedLineup,
  stackMilestonesFor,
  stackSummaryFrom,
  weeklySquadLeadersFrom,
  type DuoCombo,
  type DuoRecord,
  type SquadAppearance,
  type StackSummary,
  type WeeklySquadLeader,
} from './duoRules.ts'

export * from './duoRules.ts'

/**
 * Every row in every squad game for this server, for players linked *here*.
 *
 * Two filters, and both are load-bearing:
 *
 * - Membership. A performances row exists for anyone linked in any server, so
 *   without this a server's duos would include players who never ran `/link`
 *   in it. Opt-in is per server.
 * - Team. If two linked players met as opponents, that match has a row for
 *   each of them, and counting both would invent a duo that never played
 *   together.
 */
export async function squadAppearances(
  guildId: string,
  window?: { readonly since: Date; readonly until: Date },
  /** Stats are read from ranked games. `all` adds normal ones, for listing what was played. */
  queues: 'ranked' | 'all' = 'ranked',
): Promise<SquadAppearance[]> {
  const squadGames = await prisma.squadGame.findMany({
    where: {
      guildId,
      match: {
        ...(queues === 'ranked' ? RANKED_GAME : {}),
        ...(window ? { startedAt: { gte: window.since, lte: window.until } } : {}),
      },
    },
    select: {
      matchId: true, teamId: true, isFullSquad: true,
      match: { select: { startedAt: true, durationS: true, queueId: true } },
    },
  })
  if (squadGames.length === 0) return []

  const members = await prisma.guildMember.findMany({
    where: { guildId },
    select: { puuid: true },
  })
  if (members.length === 0) return []

  const performances = await prisma.performance.findMany({
    where: {
      matchId: { in: squadGames.map((game) => game.matchId) },
      puuid: { in: members.map((member) => member.puuid) },
    },
    select: {
      matchId: true, puuid: true, teamId: true, win: true, score: true, champion: true, role: true,
      kills: true, deaths: true, assists: true,
      objectiveTakedowns: true, visionScore: true, csPerMinute: true, isMvp: true,
      damageShare: true,
    },
  })

  const squadByMatch = new Map(squadGames.map((game) => [game.matchId, game]))

  return performances.flatMap((performance) => {
    const squadGame = squadByMatch.get(performance.matchId)
    if (!squadGame || squadGame.teamId !== performance.teamId) return []

    const { match } = squadGame

    return [
      {
        matchId: performance.matchId,
        puuid: performance.puuid,
        win: performance.win,
        score: performance.score,
        isFullSquad: squadGame.isFullSquad,
        champion: performance.champion,
        role: performance.role,
        kills: performance.kills,
        deaths: performance.deaths,
        assists: performance.assists,
        objectiveTakedowns: performance.objectiveTakedowns,
        visionScore: performance.visionScore,
        isMvp: performance.isMvp,
        csPerMinute: performance.csPerMinute,
        damageShare: performance.damageShare,
        queueId: match.queueId,
        teamId: performance.teamId,
        startedAt: match.startedAt,
        durationS: match.durationS,
      },
    ]
  })
}

/** Where each of these games' squad reports sits in Discord, for the ones that posted. */
export async function reportUrls(
  guildId: string,
  matchIds: readonly string[],
): Promise<ReadonlyMap<string, string>> {
  const games = await prisma.squadGame.findMany({
    where: { guildId, matchId: { in: [...matchIds] }, reportMessageId: { not: null } },
    select: { matchId: true, reportChannelId: true, reportMessageId: true },
  })

  return new Map(
    games.flatMap(({ matchId, reportChannelId, reportMessageId }) =>
      reportChannelId && reportMessageId
        ? [[matchId, discordUrl(guildId, reportChannelId, reportMessageId)] as const]
        : [],
    ),
  )
}

export async function duoRecords(guildId: string): Promise<DuoRecord[]> {
  return duoRecordsFrom(await squadAppearances(guildId))
}

export async function stackSummary(guildId: string): Promise<StackSummary> {
  return stackSummaryFrom(await squadAppearances(guildId))
}

export async function weeklySquadLeaders(guildId: string, now = Date.now()): Promise<WeeklySquadLeader[]> {
  const appearances = await squadAppearances(guildId, {
    since: new Date(now - WEEK_MS),
    until: new Date(now),
  })
  return weeklySquadLeadersFrom(appearances)
}

/** Display names for a set of puuids, for embeds that print rosters. */
export async function playerNames(
  puuids: readonly string[],
): Promise<ReadonlyMap<string, string>> {
  if (puuids.length === 0) return new Map()

  const players = await prisma.player.findMany({
    where: { puuid: { in: [...puuids] } },
    select: { puuid: true, gameName: true },
  })

  return new Map(players.map((player) => [player.puuid, player.gameName]))
}

export interface MatchObjectives {
  readonly kills: number
  readonly dragons: number
  readonly barons: number
  readonly heralds: number
  readonly towers: number
}

/**
 * Team objectives for one stored match, counted once per objective from
 * Riot's team block rather than summing per-player takedown credits.
 */
export async function matchTeamObjectives(
  matchId: string,
  teamId: number,
): Promise<MatchObjectives | null> {
  const row = await prisma.match.findUnique({
    where: { matchId },
    select: { raw: true },
  })
  if (!row) return null

  const parsed = matchSummary.safeParse(row.raw)
  if (!parsed.success) return null

  const team = parsed.data.info.teams.find((entry) => entry.teamId === teamId)
  if (!team) return null

  return {
    kills: team.objectives.champion.kills,
    dragons: team.objectives.dragon.kills,
    barons: team.objectives.baron.kills,
    heralds: team.objectives.riftHerald.kills,
    towers: team.objectives.tower.kills,
  }
}

/** One page of `/stack`: a five, their record, and their best game together. */
export async function stackView(guildId: string, requestedPage = 0): Promise<StackView> {
  const appearances = await squadAppearances(guildId)
  const summary = stackSummaryFrom(appearances)
  const totalLineups = summary.lineups.length
  const page = totalLineups === 0 ? 0 : Math.max(0, Math.min(requestedPage, totalLineups - 1))
  const lineup = summary.lineups[page] ?? null
  const mostPlayedKey = mostPlayedLineup(summary.lineups)?.puuids.join('|') ?? null

  const roster = lineup?.puuids ?? []
  const names = await playerNames(roster)
  const named = (puuid: string): string => names.get(puuid) ?? 'Unknown'

  const game = lineup ? featuredLineupGame(appearances, roster) : null
  const objectives =
    game && game.teamId !== undefined
      ? await matchTeamObjectives(game.matchId, game.teamId)
      : null
  const mvpRow = game?.players.find((row) => row.isMvp)

  return {
    games: summary.games,
    wins: summary.wins,
    losses: summary.losses,
    avgScore: summary.avgScore,
    page,
    totalLineups,
    bestFive: lineup
      ? {
          names: lineup.puuids.map(named),
          games: lineup.games,
          wins: lineup.wins,
          losses: lineup.losses,
          avgScore: lineup.avgScore,
          hours: lineup.hours,
          bestRun: lineup.bestRun,
          lastPlayedAt: lineup.lastPlayedAt,
          milestones: stackMilestonesFor(lineup),
          featuredGame: game
            ? {
                win: game.win,
                avgScore: game.avgScore,
                startedAt: game.startedAt,
                durationS: game.durationS,
                queueId: game.queueId,
                mvpName: mvpRow ? named(mvpRow.puuid) : undefined,
                objectives: objectives ?? undefined,
                players: game.players.map((row) => ({
                  gameName: named(row.puuid),
                  champion: row.champion,
                  role: row.role ?? null,
                  isMvp: row.isMvp ?? false,
                  kda: kda(row.kills ?? 0, row.deaths ?? 0, row.assists ?? 0),
                })),
              }
            : undefined,
          crowned: summary.crowned && page === 0,
          isMostPlayed: mostPlayedKey !== null && lineup.puuids.join('|') === mostPlayedKey,
        }
      : null,
    minGamesToCrown: MIN_LINEUP_GAMES,
    totals: summary.totals,
    bestRun: summary.bestRun,
  }
}

/** Two players' record together, for `/duo`. */
export interface DuoCard {
  readonly names: readonly [string, string]
  readonly games: number
  readonly wins: number
  readonly losses: number
  readonly avgScore: number
  readonly combo: DuoCombo
  /** Their best game together, lined up with `names`. */
  readonly best: {
    readonly queueId: number
    readonly startedAt: Date
    readonly avgScore: number
    readonly players: readonly { readonly champion: string; readonly kda: string }[]
  } | null
  /** Whether they hold the server's crown. */
  readonly crowned: boolean
}

/** The crowned duo, or the pair asked for. Null when there is none, or they have not played together. */
export async function duoCard(guildId: string, pair?: readonly [string, string]): Promise<DuoCard | null> {
  const records = await duoRecords(guildId)
  const crowned = crownedDuo(records)
  const duo = pair ? duoBetween(records, ...pair) : crowned
  if (!duo) return null

  const [names, match] = await Promise.all([
    playerNames(duo.puuids),
    duo.bestMatchId
      ? prisma.match.findUnique({
          where: { matchId: duo.bestMatchId },
          select: {
            queueId: true,
            startedAt: true,
            performances: {
              where: { puuid: { in: [...duo.puuids] } },
              select: { puuid: true, champion: true, kills: true, deaths: true, assists: true },
            },
          },
        })
      : null,
  ])
  return {
    names: [names.get(duo.puuids[0]) ?? 'Unknown', names.get(duo.puuids[1]) ?? 'Unknown'],
    games: duo.games,
    wins: duo.wins,
    losses: duo.losses,
    avgScore: duo.avgScore,
    combo: duo.combo,
    best: match && {
      queueId: match.queueId,
      startedAt: match.startedAt,
      avgScore: duo.bestAvgScore,
      players: duo.puuids.flatMap((puuid) => {
        const game = match.performances.find((performance) => performance.puuid === puuid)
        return game ? [{ champion: game.champion, kda: kda(game.kills, game.deaths, game.assists) }] : []
      }),
    },
    crowned: duo === crowned,
  }
}
