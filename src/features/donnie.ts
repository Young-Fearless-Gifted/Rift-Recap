/**
 * Everything `/donnie` shows, for the picture the site draws and for the words
 * the bot falls back to.
 *
 * Solo/Duo games only, because those are the ones that move the LP it counts.
 */
import { prisma } from '../db.ts'
import { RANKED_QUEUE_IDS } from '../matches/squad.ts'
import { roadToGold, soloForm, type RoadToGold, type SoloForm, type SoloGame } from './goldRules.ts'
import { cardStyles } from './moments.ts'

const GAMES_SHOWN = 5

export interface DonnieCard {
  readonly gameName: string
  readonly tagLine: string
  /** The champion he picked with `/card`, or the one he plays most. */
  readonly champion: string | null
  /** Null until a Solo/Duo rank has been seen. */
  readonly road: RoadToGold | null
  readonly form: SoloForm
  /** His latest games, newest first. */
  readonly games: readonly SoloGame[]
}

/** Null for someone who is not linked in this server. */
export async function donnieCard(guildId: string, puuid: string): Promise<DonnieCard | null> {
  const [member, styles, history, played] = await Promise.all([
    prisma.guildMember.findUnique({
      where: { guildId_puuid: { guildId, puuid } },
      select: { player: { select: { gameName: true, tagLine: true } } },
    }),
    cardStyles(guildId, puuid),
    prisma.rankSnapshot.findMany({
      where: { puuid, queue: 'RANKED_SOLO_5x5' },
      orderBy: { capturedAt: 'asc' },
      select: { tier: true, division: true, lp: true, capturedAt: true },
    }),
    prisma.performance.findMany({
      where: { puuid, match: { queueId: RANKED_QUEUE_IDS.RANKED_SOLO } },
      orderBy: { match: { startedAt: 'asc' } },
      select: {
        champion: true, win: true, kills: true, deaths: true, assists: true, score: true,
        match: { select: { startedAt: true } },
      },
    }),
  ])
  if (!member) return null

  const games = played.map(({ match, ...game }) => ({ ...game, startedAt: match.startedAt }))
  const form = soloForm(games)
  return {
    ...member.player,
    champion: styles.get(puuid)?.champion ?? form.mostPlayed,
    road: roadToGold(history),
    form,
    games: games.slice(-GAMES_SHOWN).reverse(),
  }
}
