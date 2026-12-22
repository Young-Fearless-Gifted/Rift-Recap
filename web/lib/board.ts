/**
 * Everything one server's page shows, from the same queries as the commands.
 *
 * The bot's rules hold here because they are the bot's own functions: one
 * leader per stat, the squad in order of games played, pairs at or above an
 * even record, and only players linked in this server.
 */
import { prisma } from '../../src/db.ts'
import { CAREER_RECORDS, RECORD_LABELS, RECORD_ORDER, formatRecordValue } from '../../src/features/alertRules.ts'
import { crownedDuo, duoRecords, listedDuos, weeklySquadLeaders } from '../../src/features/duo.ts'
import { currentRecords } from '../../src/features/records.ts'
import { seasonStats, weeklySpotlight } from '../../src/features/season.ts'
import {
  SQUAD_LEADER_LABELS,
  gameContribution,
  queueName,
  roleLabel,
  score,
  squadLeaderValue,
} from '../../src/discord/render/tokens.ts'

export interface Board {
  readonly name: string
  readonly spotlight: {
    readonly player: string
    readonly champion: string
    readonly score: string
    readonly detail: string
    /** Dates are ISO strings; the page shows them on the reader's calendar. */
    readonly playedAt: string
  } | null
  readonly leaders: readonly {
    readonly label: string
    readonly player: string
    readonly value: string
    readonly champion: string | null
    readonly playedAt: string | null
  }[]
  readonly records: readonly {
    readonly label: string
    readonly player: string
    readonly value: string
    readonly champion: string | null
    readonly career: boolean
    readonly setAt: string
  }[]
  readonly squad: readonly {
    readonly player: string
    readonly tag: string
    readonly champion: string | null
    readonly role: string | null
    readonly rank: string | null
    readonly games: number
    readonly wins: number
    readonly losses: number
    readonly mvps: number
  }[]
  readonly duos: readonly {
    readonly players: readonly [string, string]
    readonly champions: readonly [string | null, string | null]
    readonly games: number
    readonly wins: number
    readonly losses: number
    readonly crowned: boolean
  }[]
}

/** 24 random bytes, base64url. Anything else is not worth a query. */
const TOKEN = /^[\w-]{32}$/

/** The board behind a private link, or null when the link is not a live one. */
export async function boardForToken(token: string): Promise<Board | null> {
  if (!TOKEN.test(token)) return null
  const guild = await prisma.guild.findUnique({
    where: { webToken: token },
    select: { id: true, name: true },
  })
  return guild ? boardFor(guild.id, guild.name ?? 'Your server') : null
}

export async function boardFor(guildId: string, name: string): Promise<Board> {
  const [members, leaders, spotlight, held, season, duos] = await Promise.all([
    prisma.guildMember.findMany({
      where: { guildId },
      select: { player: { select: { puuid: true, gameName: true, tagLine: true } } },
    }),
    weeklySquadLeaders(guildId),
    weeklySpotlight(guildId),
    currentRecords(guildId),
    seasonStats(guildId),
    duoRecords(guildId),
  ])
  const playerOf = new Map(members.map(({ player }) => [player.puuid, player]))
  const nameOf = (puuid: string): string => playerOf.get(puuid)?.gameName ?? 'Unknown'

  const recordOf = new Map(held.map((record) => [record.key, record]))
  const crowned = crownedDuo(duos)

  return {
    name,
    spotlight: spotlight && {
      player: spotlight.gameName,
      champion: spotlight.champion,
      score: score(spotlight.score),
      detail: [gameContribution(spotlight), queueName(spotlight.queueId)].filter(Boolean).join(' · '),
      playedAt: spotlight.startedAt.toISOString(),
    },
    leaders: leaders.map((leader) => ({
      label: SQUAD_LEADER_LABELS[leader.stat],
      player: nameOf(leader.puuid),
      value: squadLeaderValue(leader.stat, leader.value),
      champion: leader.match?.champion ?? leader.champion ?? null,
      playedAt: leader.match?.startedAt?.toISOString() ?? null,
    })),
    records: RECORD_ORDER.flatMap((key) => {
      const record = recordOf.get(key)
      // Someone who has since unlinked is not shown on a page they left.
      if (!record || !playerOf.has(record.puuid)) return []
      const career = CAREER_RECORDS.includes(key)
      return [{
        label: RECORD_LABELS[key],
        player: record.gameName,
        value: formatRecordValue(key, record.value),
        champion: career ? null : record.champion,
        career,
        setAt: record.setAt.toISOString(),
      }]
    }),
    squad: [...season]
      .sort((a, b) => b.games - a.games || a.gameName.localeCompare(b.gameName))
      .map((row) => ({
        player: row.gameName,
        tag: playerOf.get(row.puuid)?.tagLine ?? '',
        champion: row.topChampion,
        role: roleLabel(row.mainRole),
        rank: row.soloRank,
        games: row.games,
        wins: row.wins,
        losses: row.games - row.wins,
        mvps: row.mvps,
      })),
    duos: listedDuos(duos).map((pair) => ({
      players: [nameOf(pair.puuids[0]), nameOf(pair.puuids[1])],
      champions: pair.champions,
      games: pair.games,
      wins: pair.wins,
      losses: pair.losses,
      crowned: pair === crowned || pair.puuids.join() === crowned?.puuids.join(),
    })),
  }
}
