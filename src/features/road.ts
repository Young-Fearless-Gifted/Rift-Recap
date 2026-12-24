/**
 * Everything `/road` and `/donnie` show, for the picture the site draws and for
 * the words the bot falls back to.
 *
 * Solo/Duo games only, because those are the ones that move the LP it counts.
 */
import { prisma } from '../db.ts'
import { RANKED_QUEUE_IDS } from '../matches/squad.ts'
import { PLAIN_CARD, cardStyles, type CardStyle } from './moments.ts'
import {
  DONNIE_QUOTES, isGoal, nextGoal, roadTo, soloForm, type Goal, type Road, type SoloForm, type SoloGame, type Voice,
} from './roadRules.ts'

const GAMES_SHOWN = 5

export interface RoadCard extends CardStyle {
  readonly gameName: string
  readonly tagLine: string
  /** Whose road it says it is: their name, or Donnie's. */
  readonly owner: string
  readonly goal: Goal
  /** Null until a Solo/Duo rank has been seen. */
  readonly road: Road | null
  readonly form: SoloForm
  /** Their latest games, newest first. */
  readonly games: readonly SoloGame[]
  /** Lines to head its parts with. Only `/donnie` has them. */
  readonly voice: Voice | null
}

/** Null for someone who is not linked in this server. */
export async function roadCard(guildId: string, puuid: string, whose: 'theirs' | 'donnie' = 'theirs'): Promise<RoadCard | null> {
  const [member, styles, history, played] = await Promise.all([
    prisma.guildMember.findUnique({
      where: { guildId_puuid: { guildId, puuid } },
      select: { goalTier: true, player: { select: { gameName: true, tagLine: true } } },
    }),
    cardStyles(guildId, puuid),
    prisma.rankSnapshot.findMany({
      where: { puuid, queue: 'RANKED_SOLO_5x5' },
      orderBy: { capturedAt: 'asc' },
      select: { tier: true, division: true, lp: true, seasonGames: true, capturedAt: true },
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
  const style = styles.get(puuid) ?? PLAIN_CARD
  const donnie = whose === 'donnie'
  const goal = donnie ? 'GOLD' : isGoal(member.goalTier) ? member.goalTier : nextGoal(history)
  return {
    ...member.player,
    ...style,
    champion: style.champion ?? form.mostPlayed,
    quote: donnie ? DONNIE_QUOTES.intro : style.quote,
    owner: donnie ? 'Donnie' : member.player.gameName,
    goal,
    // His stairs are Silver's, wherever he is standing. That is the joke.
    road: roadTo(goal, history, donnie ? 'SILVER' : undefined),
    form,
    games: games.slice(-GAMES_SHOWN).reverse(),
    voice: donnie ? DONNIE_QUOTES : null,
  }
}
