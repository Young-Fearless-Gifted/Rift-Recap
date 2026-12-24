/** A player's latest game, for the `/rate` picture. The numbers come from `matches.raw`, never from Riot. */
import { prisma } from '../db.ts'
import { matchSummary } from '../riot/schemas.ts'
import type { NextRung } from './alertRules.ts'
import type { FrameKey } from './frameRules.ts'
import { standoutNumbers, type StandoutNumber } from './lastGameRules.ts'
import type { MomentKey } from './momentRules.ts'
import { cardStyles } from './moments.ts'
import { questsOf } from './playerCard.ts'

export interface LastGame {
  readonly gameName: string
  /** The frame they put on their card. */
  readonly frame: FrameKey | null
  readonly champion: string
  readonly role: string | null
  readonly win: boolean
  readonly kills: number
  readonly deaths: number
  readonly assists: number
  readonly score: number
  readonly isMvp: boolean
  readonly queueId: number
  readonly durationS: number
  /** What they did best in it: three things, the best first. */
  readonly standouts: readonly StandoutNumber[]
  /** The moment card it earned here, or null for an ordinary game. */
  readonly card: { readonly kind: MomentKey; readonly number: number } | null
  /** The milestone they are nearest to. Null when every ladder is finished. */
  readonly quest: NextRung | null
}

/** Null for someone who is not linked in this server, or has no scored game. */
export async function lastGame(guildId: string, puuid: string): Promise<LastGame | null> {
  const [member, game] = await Promise.all([
    prisma.guildMember.findUnique({
      where: { guildId_puuid: { guildId, puuid } },
      select: { player: { select: { gameName: true } } },
    }),
    prisma.performance.findFirst({
      where: { puuid },
      orderBy: { match: { startedAt: 'desc' } },
      include: { match: true },
    }),
  ])
  if (!member || !game) return null

  const [card, quests, styles] = await Promise.all([
    prisma.moment.findFirst({
      where: { guildId, puuid, matchId: game.matchId },
      select: { kind: true, number: true },
    }),
    questsOf(guildId, puuid),
    cardStyles(guildId, puuid),
  ])
  const parsed = matchSummary.safeParse(game.match.raw)
  return {
    ...member.player,
    frame: styles.get(puuid)?.frame ?? null,
    champion: game.champion,
    role: game.role,
    win: game.win,
    kills: game.kills,
    deaths: game.deaths,
    assists: game.assists,
    score: game.score,
    isMvp: game.isMvp,
    queueId: game.match.queueId,
    durationS: game.match.durationS,
    standouts: parsed.success ? standoutNumbers(parsed.data, puuid, 3) : [],
    card,
    quest: quests[0] ?? null,
  }
}
