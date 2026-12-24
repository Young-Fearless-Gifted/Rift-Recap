/** What one night's recap says, for the post, `/recap` and the picture the site draws. */
import { prisma } from '../db.ts'
import type { NightPlayer, NightStack, SessionRecapView } from '../discord/embeds.ts'
import { discordUrl, list } from '../discord/render/tokens.ts'
import { weeklyGoal } from '../features/goal.ts'
import { standoutNumbers } from '../features/lastGameRules.ts'
import { MOMENTS, MOMENT_KEYS, momentLine } from '../features/momentRules.ts'
import { cardStyles } from '../features/moments.ts'
import { FULL_SQUAD_SIZE } from '../matches/squad.ts'
import { sideStory } from '../matches/story.ts'
import { matchSummary, type MatchSummary } from '../riot/schemas.ts'
import { carryOfTheNight, proudGames, stacksOf, worthARecap } from './sessionRules.ts'

/** One session, or null when there is nobody left in it to talk about. */
export async function sessionRecapView(sessionId: string): Promise<(SessionRecapView & { readonly guildId: string }) | null> {
  const session = await prisma.session.findUnique({
    where: { id: sessionId },
    select: {
      guildId: true, startedAt: true, lastGameAt: true,
      matches: { select: { match: { select: { matchId: true, startedAt: true, queueId: true, raw: true } } } },
      typedGames: { orderBy: { playedAt: 'asc' } },
    },
  })
  if (!session) return null
  const { guildId } = session

  const matches = session.matches
    .map(({ match }) => match)
    .sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime() || a.matchId.localeCompare(b.matchId))
  const matchIds = matches.map((match) => match.matchId)
  const linked = { player: { memberships: { some: { guildId } } } }

  const [performances, moments, reports, members, goal, styles] = await Promise.all([
    prisma.performance.findMany({
      where: { matchId: { in: matchIds }, ...linked },
      orderBy: { match: { startedAt: 'asc' } },
    }),
    prisma.moment.findMany({ where: { guildId, matchId: { in: matchIds }, ...linked } }),
    prisma.squadGame.findMany({
      where: { guildId, matchId: { in: matchIds } },
      select: { matchId: true, reportChannelId: true, reportMessageId: true },
    }),
    prisma.guildMember.findMany({
      where: { guildId },
      select: { puuid: true, player: { select: { gameName: true } } },
    }),
    weeklyGoal(guildId, session.lastGameAt),
    cardStyles(guildId),
  ])
  const nameOf = new Map(members.map((member) => [member.puuid, member.player.gameName]))
  const name = (puuid: string): string => nameOf.get(puuid) ?? 'Someone'
  const typed = session.typedGames
    .map((row) => ({ ...row, puuids: row.puuids.filter((puuid) => nameOf.has(puuid)) }))
    .filter((row) => row.puuids.length > 0)
  if (performances.length + typed.length === 0) return null

  const summaries = new Map<string, MatchSummary>()
  for (const { matchId, raw } of matches) {
    const parsed = matchSummary.safeParse(raw)
    if (parsed.success) summaries.set(matchId, parsed.data)
  }

  const people = new Map<string, typeof performances>()
  for (const row of performances) people.set(row.puuid, [...(people.get(row.puuid) ?? []), row])

  const stats = [...people].map(([puuid, games]) => ({
    puuid,
    games: games.length,
    wins: games.filter((game) => game.win).length,
    avgScore: games.reduce((sum, game) => sum + game.score, 0) / games.length,
    mvps: games.filter((game) => game.isMvp).length,
  }))
  // Carrying takes somebody to carry.
  const carry = stats.length > 1 ? carryOfTheNight(stats) : null

  const players = [...people].map(([puuid, games]): NightPlayer & { readonly puuid: string } => {
    // They are shown in the game their best card came from, or the one they played best.
    const card = moments
      .filter((moment) => moment.puuid === puuid)
      .sort((a, b) => MOMENT_KEYS.indexOf(a.kind) - MOMENT_KEYS.indexOf(b.kind))[0]
    const best = games.find((game) => game.matchId === card?.matchId) ?? [...games].sort((a, b) => b.score - a.score)[0]!
    const summary = summaries.get(best.matchId)
    const [standout] = summary ? standoutNumbers(summary, puuid, 1) : []
    const champions = new Map<string, number>()
    for (const { champion } of games) champions.set(champion, (champions.get(champion) ?? 0) + 1)
    return {
      puuid,
      gameName: name(puuid),
      games: games.length,
      isCarry: puuid === carry?.puuid,
      champions: [...champions].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([champion]) => champion),
      best: { champion: best.champion, kills: best.kills, deaths: best.deaths, assists: best.assists },
      honor: card ? { label: MOMENTS[card.kind].title, color: MOMENTS[card.kind].color } : null,
      line: card ? momentLine(card) : standout ? `${standout.value} ${standout.label}` : null,
      frame: styles.get(puuid)?.frame ?? null,
    }
  })

  const queueOf = new Map(matches.map((match) => [match.matchId, match.queueId]))
  const seats = performances.map((row) => ({
    game: row.matchId, side: row.teamId, puuid: row.puuid, win: row.win, queueId: queueOf.get(row.matchId)!,
  }))
  const stacks = stacksOf(seats, typed).map(({ puuids, ...stack }): NightStack => ({
    ...stack, names: puuids.map(name).sort((a, b) => a.localeCompare(b)),
  }))

  const typedGames = typed.reduce((sum, row) => sum + row.wins + row.losses, 0)
  const typedWins = typed.reduce((sum, row) => sum + row.wins, 0)
  const won = new Set(performances.filter((row) => row.win).map((row) => row.matchId))

  return {
    guildId,
    startedAt: session.startedAt,
    endedAt: session.lastGameAt,
    games: new Set(performances.map((row) => row.matchId)).size + typedGames,
    wins: won.size + typedWins,
    friends: new Set([...people.keys(), ...typed.flatMap((row) => row.puuids)]).size,
    // The carry first, then whoever was there longest.
    players: players
      .sort((a, b) => Number(b.isCarry) - Number(a.isCarry) || b.games - a.games || a.gameName.localeCompare(b.gameName))
      .map(({ puuid: _, ...player }) => player),
    stacks,
    log: people.size === 1
      ? proudGames(performances).map(({ champion, kills, deaths, assists, win }) => ({ champion, kills, deaths, assists, win }))
      : [],
    story: bestStory(performances, summaries, name),
    gameLinks: matchIds.flatMap((matchId, index) => {
      const report = reports.find((row) => row.matchId === matchId)
      return report?.reportChannelId && report.reportMessageId
        ? [{ number: index + 1, url: discordUrl(guildId, report.reportChannelId, report.reportMessageId) }]
        : []
    }),
    cards: moments
      .map(({ kind, number, puuid }) => ({ kind, number, gameName: name(puuid) }))
      .sort((a, b) => MOMENT_KEYS.indexOf(a.kind) - MOMENT_KEYS.indexOf(b.kind) || a.number - b.number),
    goal: goal.wins > 0 ? goal : null,
  }
}

/** The best story any of the night's games has to tell. */
function bestStory(
  performances: readonly { readonly matchId: string; readonly teamId: number; readonly puuid: string }[],
  summaries: ReadonlyMap<string, MatchSummary>,
  name: (puuid: string) => string,
): string | null {
  const sides = new Map<string, { matchId: string; teamId: number; names: string[] }>()
  for (const { matchId, teamId, puuid } of performances) {
    const key = `${matchId}|${teamId}`
    const side = sides.get(key) ?? { matchId, teamId, names: [] }
    side.names.push(name(puuid))
    sides.set(key, side)
  }
  const told = [...sides.values()].flatMap(({ matchId, teamId, names }) => {
    const summary = summaries.get(matchId)
    // Five names are a mouthful at the start of a sentence.
    const who = names.length === 1
      ? `${names[0]}’s team`
      : names.length >= FULL_SQUAD_SIZE ? 'The five-stack' : list(names.sort((a, b) => a.localeCompare(b)))
    const story = summary && sideStory(summary, teamId, who)
    return story?.line ? [story] : []
  })
  return told.sort((a, b) => b.weight - a.weight)[0]?.line ?? null
}

/** The most recent night with a recap, for `/recap`. */
export async function latestRecap(guildId: string): Promise<{ readonly sessionId: string; readonly view: SessionRecapView } | null> {
  const sessions = await prisma.session.findMany({
    where: { guildId, recapPostedAt: { not: null } },
    orderBy: { lastGameAt: 'desc' },
    take: 10,
    select: { id: true },
  })
  for (const { id } of sessions) {
    const view = await sessionRecapView(id)
    if (view && worthARecap(view)) return { sessionId: id, view }
  }
  return null
}
