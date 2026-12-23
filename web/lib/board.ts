/**
 * Everything one server's page shows, from the same queries as the commands.
 *
 * The bot's rules hold here because they are the bot's own functions: one
 * leader per stat, the players in order of games played, pairs at or above an
 * even record, and only players linked in this server.
 */
import { prisma } from '../../src/db.ts'
import {
  CAREER_RECORDS,
  RECORD_LABELS,
  RECORD_ORDER,
  formatRecordValue,
  type NextRung,
} from '../../src/features/alertRules.ts'
import { nextAwardsAt } from '../../src/features/awardRules.ts'
import {
  crownedDuo,
  duoRecordsFrom,
  latestSquadGames,
  listedDuos,
  reportUrls,
  squadAppearances,
  weeklySquadLeaders,
} from '../../src/features/duo.ts'
import { donnieCard, type DonnieCard } from '../../src/features/donnie.ts'
import { MOMENTS, MOMENT_KEYS, isGold, momentLine } from '../../src/features/momentRules.ts'
import { PLAIN_CARD, cardStyles, countUpTo } from '../../src/features/moments.ts'
import { playerCard, type PlayerCard } from '../../src/features/playerCard.ts'
import { currentRecords } from '../../src/features/records.ts'
import { cardDetailsOf, seasonStats, weeklySpotlight } from '../../src/features/season.ts'
import {
  SQUAD_LEADER_LABELS,
  discordUrl,
  gameContribution,
  kda,
  opggProfileUrl,
  playerAnchor,
  queueName,
  roleLabel,
  score,
  squadLeaderValue,
} from '../../src/discord/render/tokens.ts'
import { BADGES, type BadgeKey } from '../../src/matches/badges.ts'
import { isRankedQueue } from '../../src/matches/squad.ts'

export interface MomentCard {
  readonly id: string
  readonly number: number
  readonly title: string
  readonly color: string
  readonly gold: boolean
  /** "8 solo kills" */
  readonly line: string
  readonly player: string
  readonly champion: string
  readonly detail: string
  readonly playedAt: string
  /** Which one of this kind it is for them: 2 on a second Thief. */
  readonly times: number
}

/** Dates are ISO strings; the page shows them on the reader's calendar. */
export interface Board {
  readonly name: string
  /** The channel the bot posts in. Null when it has none. */
  readonly discordUrl: string | null
  /** When the bot posts the weekly awards. Null when it has nowhere to post them. */
  readonly awardsAt: string | null
  readonly spotlight: {
    readonly player: string
    readonly champion: string
    readonly score: string
    readonly detail: string
    readonly playedAt: string
    /** The bot's report on that game in Discord, when it posted one. */
    readonly reportUrl: string | null
  } | null
  readonly leaders: readonly {
    readonly label: string
    readonly player: string
    readonly value: string
    readonly champion: string | null
    readonly playedAt: string | null
  }[]
  /** Moment cards, newest first, then the kinds nobody here has earned yet. */
  readonly moments: readonly MomentCard[]
  readonly unearned: readonly { readonly title: string; readonly how: string }[]
  /** Every record there is. One that nobody holds yet has no player. */
  readonly records: readonly {
    readonly label: string
    readonly career: boolean
    readonly held: {
      readonly player: string
      readonly value: string
      readonly champion: string | null
      readonly setAt: string
    } | null
  }[]
  readonly players: readonly {
    readonly anchor: string
    readonly name: string
    readonly tag: string
    /** The one they chose for their card, or the one they play most. */
    readonly champion: string | null
    readonly title: { readonly label: string; readonly color: string } | null
    readonly quote: string | null
    readonly role: string | null
    readonly rank: string | null
    readonly games: number
    readonly wins: number
    readonly losses: number
    readonly mvps: number
    /** Labels of the server records they hold. */
    readonly records: readonly string[]
    readonly champions: readonly { readonly name: string; readonly games: number }[]
    readonly best: { readonly score: string; readonly champion: string; readonly playedAt: string } | null
    readonly badges: readonly { readonly emoji: string; readonly label: string; readonly count: number }[]
    readonly next: readonly NextRung[]
    readonly opggUrl: string | null
  }[]
  readonly duos: readonly {
    readonly players: readonly [string, string]
    readonly champions: readonly [string | null, string | null]
    readonly games: number
    readonly wins: number
    readonly losses: number
    readonly crowned: boolean
  }[]
  /** The latest games played together, newest first. */
  readonly games: readonly {
    readonly id: string
    readonly win: boolean
    readonly fiveStack: boolean
    readonly queue: string
    readonly playedAt: string
    readonly reportUrl: string | null
    readonly players: readonly { readonly name: string; readonly champion: string; readonly mvp: boolean }[]
  }[]
}

/** How many games the page lists. */
const GAMES_SHOWN = 6

/** 24 random bytes, base64url. Anything else is not worth a query. */
const TOKEN = /^[\w-]{32}$/

/** The board behind a private link, or null when the link is not a live one. */
export async function boardForToken(token: string): Promise<Board | null> {
  if (!TOKEN.test(token)) return null
  const guild = await prisma.guild.findUnique({
    where: { webToken: token },
    select: { id: true, name: true, reportChannelId: true },
  })
  return guild ? boardFor(guild) : null
}

/** The server this private link belongs to. */
async function guildIdOf(token: string): Promise<string | null> {
  if (!TOKEN.test(token)) return null
  return (await prisma.guild.findUnique({ where: { webToken: token }, select: { id: true } }))?.id ?? null
}

/** What the `/profile` picture shows about one of its players. */
export async function cardForToken(token: string, puuid: string): Promise<PlayerCard | null> {
  const guildId = await guildIdOf(token)
  return guildId ? playerCard(guildId, puuid) : null
}

/** What the `/donnie` picture shows. */
export async function donnieForToken(token: string, puuid: string): Promise<DonnieCard | null> {
  const guildId = await guildIdOf(token)
  return guildId ? donnieCard(guildId, puuid) : null
}

/** Moment cards of players still linked in the server, newest first. */
async function momentCards(where: { readonly guildId: string } | { readonly id: string }): Promise<MomentCard[]> {
  const rows = await prisma.moment.findMany({
    where,
    orderBy: { number: 'asc' },
    select: {
      id: true, number: true, kind: true, value: true, record: true, puuid: true, guildId: true,
      player: { select: { gameName: true, memberships: { select: { guildId: true } } } },
      match: { select: { queueId: true, startedAt: true, performances: { select: {
        puuid: true, champion: true, kills: true, deaths: true, assists: true,
      } } } },
    },
  })

  const counts = new Map<string, number>()
  const cards = rows.flatMap((row): MomentCard[] => {
    const game = row.match.performances.find((performance) => performance.puuid === row.puuid)
    const linked = row.player.memberships.some((membership) => membership.guildId === row.guildId)
    if (!game || !linked) return []
    const key = `${row.puuid}|${row.kind}`
    counts.set(key, (counts.get(key) ?? 0) + 1)
    return [{
      id: row.id,
      number: row.number,
      title: MOMENTS[row.kind].title,
      color: MOMENTS[row.kind].color,
      gold: isGold(row.kind),
      line: momentLine(row),
      player: row.player.gameName,
      champion: game.champion,
      detail: `${kda(game.kills, game.deaths, game.assists)} · ${queueName(row.match.queueId)}`,
      playedAt: row.match.startedAt.toISOString(),
      times: counts.get(key) ?? 1,
    }]
  })
  return cards.reverse()
}

const CARD_ID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/

/** One card for its picture, with its owner's quote. Null once the page is off or they have left. */
export async function momentById(id: string): Promise<(MomentCard & { readonly quote: string | null }) | null> {
  if (!CARD_ID.test(id)) return null
  const moment = await prisma.moment.findUnique({
    where: { id },
    select: { guildId: true, puuid: true, kind: true, number: true, guild: { select: { webToken: true } } },
  })
  if (!moment?.guild.webToken) return null
  const { guildId, puuid, kind, number } = moment
  const [[card], styles, times] = await Promise.all([
    momentCards({ id }),
    cardStyles(guildId, puuid),
    countUpTo(guildId, puuid, kind, number),
  ])
  return card ? { ...card, times, quote: styles.get(puuid)?.quote ?? null } : null
}

export async function boardFor(guild: {
  readonly id: string
  readonly name: string | null
  readonly reportChannelId: string | null
}): Promise<Board> {
  const guildId = guild.id
  const [members, leaders, spotlight, held, season, details, appearances, styles, earned] = await Promise.all([
    prisma.guildMember.findMany({
      where: { guildId },
      select: { player: { select: { puuid: true, gameName: true, tagLine: true } } },
    }),
    weeklySquadLeaders(guildId),
    weeklySpotlight(guildId),
    currentRecords(guildId),
    seasonStats(guildId),
    cardDetailsOf(guildId),
    squadAppearances(guildId, undefined, 'all'),
    cardStyles(guildId),
    momentCards({ guildId }),
  ])
  const playerOf = new Map(members.map(({ player }) => [player.puuid, player]))
  const nameOf = (puuid: string): string => playerOf.get(puuid)?.gameName ?? 'Unknown'

  // Someone who has since unlinked is not shown on a page they left.
  const recordOf = new Map(
    held.filter((record) => playerOf.has(record.puuid)).map((record) => [record.key, record]),
  )
  const duos = duoRecordsFrom(appearances.filter((game) => isRankedQueue(game.queueId ?? 0)))
  const crowned = crownedDuo(duos)
  const games = latestSquadGames(appearances, GAMES_SHOWN)
  const reports = await reportUrls(guildId, [
    ...games.map((game) => game.matchId),
    ...(spotlight ? [spotlight.matchId] : []),
  ])

  return {
    name: guild.name ?? 'Your server',
    discordUrl: guild.reportChannelId && discordUrl(guildId, guild.reportChannelId),
    awardsAt: guild.reportChannelId && nextAwardsAt(new Date()).toISOString(),
    spotlight: spotlight && {
      player: spotlight.gameName,
      champion: spotlight.champion,
      score: score(spotlight.score),
      detail: [gameContribution(spotlight), queueName(spotlight.queueId)].filter(Boolean).join(' · '),
      playedAt: spotlight.startedAt.toISOString(),
      reportUrl: reports.get(spotlight.matchId) ?? null,
    },
    leaders: leaders.map((leader) => ({
      label: SQUAD_LEADER_LABELS[leader.stat],
      player: nameOf(leader.puuid),
      value: squadLeaderValue(leader.stat, leader.value),
      champion: leader.match?.champion ?? leader.champion ?? null,
      playedAt: leader.match?.startedAt?.toISOString() ?? null,
    })),
    moments: earned,
    unearned: MOMENT_KEYS.filter((kind) => !earned.some((card) => card.title === MOMENTS[kind].title)).map(
      (kind) => ({ title: MOMENTS[kind].title, how: MOMENTS[kind].how }),
    ),
    records: RECORD_ORDER.map((key) => {
      const record = recordOf.get(key)
      const career = CAREER_RECORDS.includes(key)
      return {
        label: RECORD_LABELS[key],
        career,
        held: record
          ? {
              player: record.gameName,
              value: formatRecordValue(key, record.value),
              champion: career ? null : record.champion,
              setAt: record.setAt.toISOString(),
            }
          : null,
      }
    }),
    players: [...season]
      .sort((a, b) => b.games - a.games || a.gameName.localeCompare(b.gameName))
      .map((row) => {
        const tag = playerOf.get(row.puuid)?.tagLine ?? ''
        const more = details.get(row.puuid)
        const style = styles.get(row.puuid) ?? PLAIN_CARD
        return {
          anchor: playerAnchor(row.gameName, tag),
          name: row.gameName,
          tag,
          champion: style.champion ?? row.topChampion,
          title: style.title && { label: MOMENTS[style.title].title, color: MOMENTS[style.title].color },
          quote: style.quote,
          role: roleLabel(row.mainRole),
          rank: row.soloRank,
          games: row.games,
          wins: row.wins,
          losses: row.games - row.wins,
          mvps: row.mvps,
          records: RECORD_ORDER.filter((key) => recordOf.get(key)?.puuid === row.puuid).map(
            (key) => RECORD_LABELS[key],
          ),
          champions: (more?.champions ?? []).map((entry) => ({ name: entry.champion, games: entry.games })),
          best: more?.best
            ? {
                score: score(more.best.score),
                champion: more.best.champion,
                playedAt: more.best.startedAt.toISOString(),
              }
            : null,
          badges: (more?.badges ?? []).map(({ key, count }) => {
            const { emoji, label } = BADGES[key as BadgeKey]
            return { emoji, label, count }
          }),
          next: more?.next ?? [],
          opggUrl: opggProfileUrl(row.gameName, tag),
        }
      }),
    duos: listedDuos(duos).map((pair) => ({
      players: [nameOf(pair.puuids[0]), nameOf(pair.puuids[1])],
      champions: pair.champions,
      games: pair.games,
      wins: pair.wins,
      losses: pair.losses,
      crowned: pair === crowned,
    })),
    games: games.map((game) => ({
      id: game.matchId,
      win: game.win,
      fiveStack: game.isFullSquad,
      queue: queueName(game.queueId ?? 0),
      playedAt: (game.startedAt ?? new Date(0)).toISOString(),
      reportUrl: reports.get(game.matchId) ?? null,
      players: game.players.map((player) => ({
        name: nameOf(player.puuid),
        champion: player.champion,
        mvp: player.isMvp ?? false,
      })),
    })),
  }
}
