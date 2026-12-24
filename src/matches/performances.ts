import { prisma } from '../db.ts'
import { logger } from '../logger.ts'
import { sideOf, type MatchSummary } from '../riot/schemas.ts'
import {
  assignBadges,
  badgeStatsOf,
  findMvp,
  type BadgeKey,
  type SquadMember,
} from './badges.ts'
import { REMAKE_THRESHOLD_S, creepScore, scoreLobby } from './scoreLeague.ts'
import { isRiftQueue } from './squad.ts'

/**
 * Score a stored match and write one performances row per linked player.
 *
 * Scores compare each player against ALL TEN in the lobby; only linked players
 * are persisted. Everyone else stays inside matches.raw and is never displayed.
 */
export async function recordPerformances(matchId: string, match: MatchSummary): Promise<number> {
  if (match.info.gameDuration < REMAKE_THRESHOLD_S) {
    logger.debug({ matchId, duration: match.info.gameDuration }, 'skipping remake')
    return 0
  }

  // Linked in some server now, or already scored for this game: someone who has
  // unlinked keeps their history through a rescore but gains no new games.
  const linkedRows = await prisma.player.findMany({
    where: {
      puuid: { in: match.info.participants.map((p) => p.puuid) },
      OR: [{ memberships: { some: {} } }, { performances: { some: { matchId } } }],
    },
    select: { puuid: true },
  })
  const linked = new Set(linkedRows.map((row) => row.puuid))
  if (linked.size === 0) return 0

  const scored = scoreLobby(match)
  const minutes = Math.max(match.info.gameDuration, 1) / 60

  // A squad is the linked players who shared a team in this match.
  const squads = new Map<number, SquadMember[]>()
  for (const participant of match.info.participants) {
    if (!linked.has(participant.puuid)) continue
    const player = scored.get(participant.puuid)
    if (!player) continue

    const squad = squads.get(sideOf(participant)) ?? []
    squad.push({
      puuid: participant.puuid,
      score: player.score,
      badgeStats: badgeStatsOf(
        participant,
        player.stats.killParticipation,
        player.stats.csPerMinute,
        player.stats.damageShare,
        isRiftQueue(match.info.queueId),
      ),
    })
    squads.set(sideOf(participant), squad)
  }

  const badges = new Map<string, BadgeKey>()
  const mvps = new Set<string>()
  for (const squad of squads.values()) {
    const mvp = findMvp(squad)
    if (mvp) mvps.add(mvp)
    for (const [puuid, badge] of assignBadges(squad)) badges.set(puuid, badge)
  }

  let written = 0
  for (const participant of match.info.participants) {
    if (!linked.has(participant.puuid)) continue
    const player = scored.get(participant.puuid)
    if (!player) continue

    const isMvp = mvps.has(participant.puuid)
    const row = {
      teamId: sideOf(participant),
      win: participant.win,
      champion: participant.championName,
      role: player.role,

      kills: participant.kills,
      deaths: participant.deaths,
      assists: participant.assists,

      damageToChampions: participant.totalDamageDealtToChampions,
      damageTaken: participant.totalDamageTaken,
      visionScore: participant.visionScore,
      creepScore: creepScore(participant),
      goldEarned: participant.goldEarned,
      objectiveTakedowns:
        participant.dragonKills + participant.baronKills + participant.turretTakedowns,

      killParticipation: player.stats.killParticipation,
      damageShare: player.stats.damageShare,
      csPerMinute: player.stats.csPerMinute,
      goldPerMinute: participant.goldEarned / minutes,
      visionPerMinute: participant.visionScore / minutes,
      placement: participant.subteamPlacement || null,

      score: player.score,
      badge: isMvp ? ('MVP' as const) : (badges.get(participant.puuid) ?? null),
      isMvp,
    }

    await prisma.performance.upsert({
      where: { matchId_puuid: { matchId, puuid: participant.puuid } },
      create: { matchId, puuid: participant.puuid, ...row },
      update: row,
    })
    written++
  }

  return written
}
