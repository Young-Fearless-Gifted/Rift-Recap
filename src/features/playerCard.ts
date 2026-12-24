/**
 * A player's card with what is around it: their collection and their quests.
 *
 * `/profile` shows this as a picture the site draws, and in words when it
 * cannot, so both are read from here. The long stats live on the back of the
 * card on the page and on OP.GG, not in the channel.
 */
import { prisma } from '../db.ts'
import { RANKED_GAME } from '../matches/squad.ts'
import { nextRungs, rankLabel, type NextRung } from './alertRules.ts'
import { MOMENT_KEYS, type MomentKey } from './momentRules.ts'
import { PLAIN_CARD, cardStyles, type CardStyle } from './moments.ts'

export interface PlayerCard extends CardStyle {
  readonly gameName: string
  readonly tagLine: string
  /** The champion they chose, or the one they play most. */
  readonly champion: string | null
  /** "Platinum IV · 29 LP" in Solo/Duo. Null without a rank. */
  readonly rank: string | null
  /** Every kind of moment card there is, and how many of each they have here. */
  readonly collection: readonly { readonly kind: MomentKey; readonly count: number }[]
  /** Nearest first. */
  readonly quests: readonly NextRung[]
}

/** The next milestone on each ladder, nearest first. */
export async function questsOf(guildId: string, puuid: string): Promise<NextRung[]> {
  const ranked = { puuid, match: RANKED_GAME }
  const [games, mvps, wonOn, milestones] = await Promise.all([
    prisma.performance.count({ where: ranked }),
    prisma.performance.count({ where: { ...ranked, isMvp: true } }),
    prisma.performance.groupBy({ by: ['champion'], where: { ...ranked, win: true } }),
    prisma.milestone.findMany({ where: { guildId, puuid }, select: { key: true, detail: true } }),
  ])
  return nextRungs({ games, mvps, championsWonOn: wonOn.length }, milestones)
}

/** Null for someone who is not linked in this server. */
export async function playerCard(guildId: string, puuid: string): Promise<PlayerCard | null> {
  const [member, styles, moments, rank, played, quests] = await Promise.all([
    prisma.guildMember.findUnique({
      where: { guildId_puuid: { guildId, puuid } },
      select: { player: { select: { gameName: true, tagLine: true } } },
    }),
    cardStyles(guildId, puuid),
    prisma.moment.groupBy({ by: ['kind'], where: { guildId, puuid }, _count: { kind: true } }),
    prisma.rankSnapshot.findFirst({
      where: { puuid, queue: 'RANKED_SOLO_5x5' },
      orderBy: { capturedAt: 'desc' },
      select: { tier: true, division: true, lp: true },
    }),
    prisma.performance.groupBy({
      by: ['champion'],
      where: { puuid, match: RANKED_GAME },
      _count: { champion: true },
      orderBy: [{ _count: { champion: 'desc' } }, { champion: 'asc' }],
      take: 1,
    }),
    questsOf(guildId, puuid),
  ])
  if (!member) return null

  const style = styles.get(puuid) ?? PLAIN_CARD
  const counts = new Map(moments.map((moment) => [moment.kind, moment._count.kind]))
  return {
    ...member.player,
    ...style,
    champion: style.champion ?? played[0]?.champion ?? null,
    rank: rank && `${rankLabel(rank)} · ${rank.lp} LP`,
    collection: MOMENT_KEYS.map((kind) => ({ kind, count: counts.get(kind) ?? 0 })),
    quests,
  }
}
