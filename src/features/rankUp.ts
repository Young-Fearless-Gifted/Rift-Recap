/** Someone reaching a rank for the first time this season, for the picture the site draws. */
import { prisma } from '../db.ts'
import { queueName } from '../discord/render/tokens.ts'
import { RANKED_QUEUE_IDS } from '../matches/squad.ts'
import { TIERS, isNewPeak, rankLabel, seasonBest } from './alertRules.ts'
import { PLAIN_CARD, cardStyles, type CardStyle } from './moments.ts'
import { isGoal, roadStats, roadTo, soloForm, type Step } from './roadRules.ts'

const QUEUE_IDS: Record<string, number> = {
  RANKED_SOLO_5x5: RANKED_QUEUE_IDS.RANKED_SOLO,
  RANKED_FLEX_SR: RANKED_QUEUE_IDS.RANKED_FLEX,
  RANKED_PREMADE_5x5: RANKED_QUEUE_IDS.RANKED_5S,
}

export interface RankUpCard extends CardStyle {
  readonly gameName: string
  /** "Gold IV" */
  readonly rank: string
  readonly tier: string
  /** True the first time in a whole new tier, which is the big one. */
  readonly newTier: boolean
  readonly from: string
  readonly queue: string
  readonly stats: readonly { readonly value: string; readonly label: string }[]
  /** The divisions of the tier they are in, and the next one up. Empty from Master on. */
  readonly steps: readonly Step[]
}

/** Null when there is no climb on record to show. */
export async function rankUpCard(guildId: string, puuid: string, queue: string): Promise<RankUpCard | null> {
  const queueId = QUEUE_IDS[queue]
  if (queueId === undefined) return null
  const [member, styles, history, played] = await Promise.all([
    prisma.guildMember.findUnique({
      where: { guildId_puuid: { guildId, puuid } },
      select: { player: { select: { gameName: true } } },
    }),
    cardStyles(guildId, puuid),
    prisma.rankSnapshot.findMany({ where: { puuid, queue }, orderBy: { capturedAt: 'asc' } }),
    prisma.performance.findMany({
      where: { puuid, match: { queueId } },
      orderBy: { match: { startedAt: 'asc' } },
      include: { match: { select: { startedAt: true } } },
    }),
  ])
  const now = history.at(-1)
  const earlier = now ? history.slice(0, history.findLastIndex((rank) => rankLabel(rank) !== rankLabel(now)) + 1) : []
  // The best they had been before they got here.
  const before = seasonBest(earlier)
  if (!member || !now || !before || !isNewPeak(earlier, now)) return null

  const form = soloForm(played.map(({ match, ...game }) => ({ ...game, startedAt: match.startedAt })))
  const style = styles.get(puuid) ?? PLAIN_CARD
  const next = TIERS[TIERS.indexOf(now.tier as (typeof TIERS)[number]) + 1]
  return {
    ...style,
    champion: style.champion ?? form.mostPlayed,
    gameName: member.player.gameName,
    rank: rankLabel(now),
    tier: now.tier,
    newTier: now.tier !== before.tier,
    from: rankLabel(before),
    queue: queueName(queueId),
    stats: roadStats(form),
    steps: isGoal(next) ? (roadTo(next, [now])?.steps ?? []) : [],
  }
}
