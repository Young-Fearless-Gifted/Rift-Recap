/**
 * A year in review, for one player or for the whole server.
 *
 * Every mode counts toward the games and the hours. Like everything else, it is
 * only what there is to be glad about: nothing here counts a loss.
 */
import { prisma } from '../db.ts'
import { championName, kda, monthDay, proudRecord } from '../discord/render/tokens.ts'
import { FULL_SQUAD_SIZE, isRankedQueue } from '../matches/squad.ts'
import { longestWinStreak } from './alertRules.ts'
import { AWARDS_TIME_ZONE, yearStart } from './awardRules.ts'
import { MOMENTS, MOMENT_KEYS, momentLine } from './momentRules.ts'
import { PLAIN_CARD, cardStyles, type CardStyle } from './moments.ts'

export interface Wrapped {
  readonly year: number
  /** Whose year it was: a player's name, or the server's. */
  readonly name: string
  readonly games: number
  readonly hours: number
  /** The rest of it in numbers, best first. */
  readonly stats: readonly { readonly value: string; readonly label: string }[]
  /** What was played most. */
  readonly champions: readonly { readonly champion: string; readonly games: number }[]
  /** Lines worth reading out: who they played with, their best game, the comeback. */
  readonly highlights: readonly { readonly title: string; readonly text: string }[]
  /** Their own card, or everyone who played, most games first. */
  readonly faces: readonly { readonly name: string; readonly champion: string | null; readonly skin: number; readonly frame: CardStyle['frame'] }[]
}

const CHAMPIONS_SHOWN = 3
const FACES_SHOWN = 8

/** Nothing at all for a zero. */
const count = (n: number, one: string, many = `${one}s`): { value: string; label: string }[] =>
  n === 0 ? [] : [{ value: n.toLocaleString('en-US'), label: n === 1 ? one : many }]

/** Null when there is nothing to look back on. */
export async function wrapped(guildId: string, year: number, puuid?: string): Promise<Wrapped | null> {
  const window = { gte: yearStart(year), lt: yearStart(year + 1) }
  const [guild, members, styles] = await Promise.all([
    prisma.guild.findUnique({ where: { id: guildId }, select: { name: true } }),
    prisma.guildMember.findMany({ where: { guildId }, select: { puuid: true, player: { select: { gameName: true } } } }),
    cardStyles(guildId),
  ])
  const names = new Map(members.map((member) => [member.puuid, member.player.gameName]))
  if (puuid && !names.has(puuid)) return null
  const who = puuid ? [puuid] : [...names.keys()]

  const [rows, moments, squads] = await Promise.all([
    prisma.performance.findMany({
      where: { puuid: { in: who }, match: { startedAt: window } },
      orderBy: { match: { startedAt: 'asc' } },
      include: { match: { select: { queueId: true, startedAt: true, durationS: true } } },
    }),
    prisma.moment.findMany({ where: { guildId, puuid: { in: who }, match: { startedAt: window } }, include: { match: { select: { startedAt: true } } } }),
    prisma.squadGame.findMany({
      where: { guildId, match: { startedAt: window } },
      select: {
        teamId: true, size: true, matchId: true,
        match: { select: { performances: { select: { puuid: true, teamId: true, win: true } } } },
      },
    }),
  ])
  if (rows.length === 0) return null

  // A game five friends were in is one game and one lot of hours.
  const games = new Map(rows.map((row) => [row.matchId, row.match]))
  const hours = Math.round([...games.values()].reduce((sum, match) => sum + match.durationS, 0) / 3_600)
  const champions = tally(rows.map((row) => row.champion))
  const ranked = rows.filter((row) => isRankedQueue(row.match.queueId))
  const together = squads
    .map((squad) => ({ ...squad, team: squad.match.performances.filter((row) => row.teamId === squad.teamId && names.has(row.puuid)) }))
    .filter((squad) => !puuid || squad.team.some((row) => row.puuid === puuid))
  const wonTogether = together.filter((squad) => squad.team[0]?.win).length

  const best = [...ranked].sort((a, b) => b.score - a.score)[0]
  const rarest = [...moments].sort((a, b) => MOMENT_KEYS.indexOf(a.kind) - MOMENT_KEYS.indexOf(b.kind) || b.value - a.value)[0]
  const day = (at: Date): string => monthDay(at, AWARDS_TIME_ZONE)
  const nameOf = (id: string): string => names.get(id) ?? 'Someone'

  const mates = tally(together.flatMap((squad) => squad.team.map((row) => row.puuid)).filter((id) => id !== puuid))
  const [mate] = mates
  const wonWithMate = mate
    ? together.filter((squad) => squad.team[0]?.win && squad.team.some((row) => row.puuid === mate[0])).length
    : 0
  const fives = together.filter((squad) => squad.size >= FULL_SQUAD_SIZE).length
  const streak = longestWinStreak(ranked.map((row) => row.win))

  const highlights = [
    puuid && mate
      ? {
          title: 'Played most with',
          text: [nameOf(mate[0]), `${mate[1]} game${mate[1] === 1 ? '' : 's'}`, proudRecord(wonWithMate, mate[1] - wonWithMate)],
        }
      : null,
    best && {
      title: 'Best game',
      text: [puuid ? null : nameOf(best.puuid), `${kda(best.kills, best.deaths, best.assists)} on ${championName(best.champion)}`, day(best.match.startedAt)],
    },
    rarest && {
      title: 'Rarest card',
      text: [puuid ? null : nameOf(rarest.puuid), MOMENTS[rarest.kind].title, momentLine(rarest), day(rarest.match.startedAt)],
    },
  ].flatMap((entry) => (entry ? [{ title: entry.title, text: entry.text.filter(Boolean).join(' · ') }] : []))

  const everyone = tally(rows.map((row) => row.puuid))
  return {
    year,
    name: puuid ? nameOf(puuid) : (guild?.name ?? 'Your server'),
    games: games.size,
    hours,
    stats: puuid
      ? [
          ...count(rows.filter((row) => row.win).length, 'win'),
          ...count(ranked.filter((row) => row.isMvp).length, 'MVP'),
          ...count(moments.length, 'moment card'),
          ...(streak > 1 ? count(streak, 'win in a row', 'wins in a row') : []),
          ...count(champions.length, 'champion'),
        ]
      : [
          ...count(wonTogether, 'win together', 'wins together'),
          ...count(fives, 'five-stack'),
          ...count(moments.length, 'moment card'),
          ...count(champions.length, 'champion'),
        ],
    champions: champions.slice(0, CHAMPIONS_SHOWN).map(([champion, played]) => ({ champion, games: played })),
    highlights,
    faces: everyone.slice(0, FACES_SHOWN).map(([id]) => {
      const style = styles.get(id) ?? PLAIN_CARD
      const played = tally(rows.filter((row) => row.puuid === id).map((row) => row.champion))
      return { name: nameOf(id), champion: style.champion ?? played[0]?.[0] ?? null, skin: style.skin, frame: style.frame }
    }),
  }
}

/** Most first. Ties go to whichever name sorts first, for stability. */
const tally = (items: readonly string[]): [string, number][] => {
  const counts = new Map<string, number>()
  for (const item of items) counts.set(item, (counts.get(item) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
}
