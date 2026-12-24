/**
 * What the report on one game says, for the post and for the picture the site
 * draws. Both read it from here, so they can never tell two different stories.
 */
import { prisma } from '../db.ts'
import type { ReportMember, SquadReportView } from '../discord/embeds.ts'
import { inLineupOrder } from '../features/duoRules.ts'
import { weeklyGoal } from '../features/goal.ts'
import { standoutNumbers } from '../features/lastGameRules.ts'
import { MOMENTS, momentLine } from '../features/momentRules.ts'
import { cardStyles } from '../features/moments.ts'
import { matchSummary, sideOf } from '../riot/schemas.ts'
import { BADGES, MVP, badgeLine, type BadgeKey } from './badges.ts'
import { squadHeading } from './squad.ts'
import { sideStory } from './story.ts'

/** Null when these friends did not play it together, or nobody in it is linked here any more. */
export async function squadReportView(guildId: string, matchId: string): Promise<SquadReportView | null> {
  const game = await prisma.squadGame.findUnique({
    where: { guildId_matchId: { guildId, matchId } },
    select: { teamId: true, match: { select: { raw: true, startedAt: true } } },
  })
  const parsed = game && matchSummary.safeParse(game.match.raw)
  if (!game || !parsed?.success) return null
  const match = parsed.data

  const [performances, moments, goal, styles] = await Promise.all([
    prisma.performance.findMany({
      where: { matchId, teamId: game.teamId, player: { memberships: { some: { guildId } } } },
      include: { player: { select: { gameName: true, tagLine: true } } },
    }),
    prisma.moment.findMany({ where: { guildId, matchId } }),
    // Counted up to the end of this game, so an old report never shows a later week.
    weeklyGoal(guildId, new Date(game.match.startedAt.getTime() + (match.info.gameDuration + 1) * 1_000)),
    cardStyles(guildId),
  ])
  if (performances.length === 0) return null

  const players = inLineupOrder(performances).map((row) => {
    const card = moments.find((moment) => moment.puuid === row.puuid)
    const [standout, second] = standoutNumbers(match, row.puuid)
    const badge = row.badge && row.badge !== 'MVP' ? (row.badge as BadgeKey) : null
    // Everyone earns the comeback card together, so it goes under the picture and
    // the ribbon keeps what was theirs alone.
    const own = card && card.kind !== 'COMEBACK' ? card : null
    const honor = row.isMvp
      ? MVP
      : own ? { label: MOMENTS[own.kind].title, color: MOMENTS[own.kind].color } : badge && BADGES[badge]
    const member: ReportMember = {
      ...row.player,
      champion: row.champion,
      role: row.role,
      kills: row.kills,
      deaths: row.deaths,
      assists: row.assists,
      isMvp: row.isMvp,
      honor: honor && { label: honor.label, color: honor.color },
      line: own ? momentLine(own) : !row.isMvp && badge ? badgeLine(badge, row) : standout ? `${standout.value} ${standout.label}` : null,
      frame: styles.get(row.puuid)?.frame ?? null,
      damageShare: row.damageShare,
      killParticipation: row.killParticipation,
      csPerMinute: row.csPerMinute,
      visionScore: row.visionScore,
    }
    // Said out loud, so not the same thing that is already on their card.
    const did = (own ? standout : (second ?? standout))?.did
    return { member, did, cameBack: card?.kind === 'COMEBACK' }
  })

  const side = match.info.participants.filter((participant) => sideOf(participant) === game.teamId)
  const team = match.info.teams.find((entry) => entry.teamId === game.teamId)
  const win = side[0]?.win ?? false
  const total = (of: 'kills' | 'deaths' | 'assists'): number => side.reduce((sum, player) => sum + player[of], 0)

  const told = sideStory(match, game.teamId)
  const best = players.find(({ member, did }) => member.isMvp && did) ?? players.find(({ did }) => did)
  const cameBack = players.filter((player) => player.cameBack).map(({ member }) => member.gameName)
  return {
    queueId: match.info.queueId,
    win,
    durationS: match.info.gameDuration,
    size: players.length,
    placement: side[0]?.subteamPlacement || null,
    teamKills: total('kills'),
    teamDeaths: total('deaths'),
    teamAssists: total('assists'),
    dragons: team?.objectives.dragon.kills ?? 0,
    barons: team?.objectives.baron.kills ?? 0,
    towers: team?.objectives.tower.kills ?? 0,
    heralds: team?.objectives.riftHerald.kills ?? 0,
    members: players.map(({ member }) => member),
    heading: squadHeading(players.length, match.info.queueId),
    line: told?.line ?? (best ? `${best.member.gameName} ${best.did}.` : null),
    // A graph of a game going wrong is not something to hang in a channel.
    lead: win && told ? told.lead : null,
    teamCard: cameBack.length > 1 ? { title: MOMENTS.COMEBACK.title, names: cameBack } : null,
    // Only a win moves it, and past the target there is nothing left to say.
    goal: win && goal.wins <= goal.target ? goal : null,
  }
}
