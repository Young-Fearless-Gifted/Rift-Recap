/**
 * Moment cards: handing them out, and how each player dressed up their own.
 *
 * A card is written before it is announced, and a game that already has one
 * never earns another, so a drop posts once.
 */
import { prisma } from '../db.ts'
import { Prisma } from '../generated/client.ts'
import { climbedFrom } from '../matches/story.ts'
import { isRiftQueue } from '../matches/squad.ts'
import { sideOf, type MatchSummary } from '../riot/schemas.ts'
import { CAREER_RECORDS, RECORD_ORDER, type RecordKey } from './alertRules.ts'
import { framesUnlocked, type FrameKey } from './frameRules.ts'
import { isBetterMoment, momentOf, type MomentGame, type MomentHit, type MomentKey } from './momentRules.ts'

export interface EarnedMoment extends MomentHit {
  readonly id: string
  readonly number: number
  readonly puuid: string
}

/** The server records each player's game set, best known first. */
export type RecordsSet = ReadonlyMap<string, { readonly key: RecordKey; readonly value: number }>

/** The records a match still holds. For old games, where the moment they were set has passed. */
export async function recordsHeldBy(guildId: string, matchId: string): Promise<RecordsSet> {
  const held = await prisma.serverRecord.findMany({ where: { guildId, matchId } })
  return firstRecordOf(held.map((row) => ({ puuid: row.puuid, key: row.recordKey as RecordKey, value: row.value })))
}

/** One record per player, in the order the hall of fame lists them. Running totals belong to no one game. */
export function firstRecordOf(
  records: readonly { readonly puuid: string; readonly key: RecordKey; readonly value: number }[],
): RecordsSet {
  const first = new Map<string, { key: RecordKey; value: number }>()
  for (const key of RECORD_ORDER) {
    if (CAREER_RECORDS.includes(key)) continue
    for (const record of records) {
      if (record.key === key && !first.has(record.puuid)) first.set(record.puuid, { key, value: record.value })
    }
  }
  return first
}

/** What one player did in a game, in the terms the cards are decided on. */
function momentGame(
  match: MatchSummary,
  puuid: string,
  score: number,
  record: MomentGame['record'],
): MomentGame | null {
  const game = match.info.participants.find((participant) => participant.puuid === puuid)
  if (!game) return null
  const { challenges } = game
  return {
    ...game,
    score,
    record,
    rift: isRiftQueue(match.info.queueId),
    comeback: climbedFrom(match, sideOf(game)),
    soloKills: challenges?.soloKills ?? 0,
    objectivesStolen: game.objectivesStolen ?? 0,
    closeCalls: challenges?.survivedSingleDigitHpCount ?? 0,
    alliesSaved: challenges?.saveAllyFromDeath ?? 0,
    outnumberedKills: challenges?.outnumberedKills ?? 0,
    enemyJungle: challenges?.enemyJungleMonsterKills ?? 0,
    dragons: challenges?.dragonTakedowns ?? 0,
    healing: challenges?.effectiveHealAndShielding ?? 0,
    mitigated: game.damageSelfMitigated,
    vision: game.visionScore,
  }
}

/** Write the cards this match earned for a server's linked players, and return the new ones. */
export async function checkMoments(
  guildId: string,
  matchId: string,
  match: MatchSummary,
  records: RecordsSet,
): Promise<EarnedMoment[]> {
  const performances = await prisma.performance.findMany({
    where: { matchId, player: { memberships: { some: { guildId } } } },
    orderBy: { score: 'desc' },
    select: { puuid: true, score: true },
  })

  const earned: EarnedMoment[] = []
  for (const { puuid, score } of performances) {
    const game = momentGame(match, puuid, score, records.get(puuid) ?? null)
    const hit = game && momentOf(game)
    if (!hit) continue

    const held = await prisma.moment.findUnique({
      where: { guildId_matchId_puuid: { guildId, matchId, puuid } },
      select: { id: true, kind: true },
    })
    if (held) {
      if (isBetterMoment(hit.kind, held.kind)) await prisma.moment.update({ where: { id: held.id }, data: hit })
      continue
    }
    const created = await createNumbered({ guildId, matchId, puuid, ...hit })
    if (created) earned.push({ ...hit, ...created, puuid })
  }
  return earned
}

/** The next number in the server, tried again if another game took it in the meantime. */
async function createNumbered(
  data: MomentHit & { readonly guildId: string; readonly matchId: string; readonly puuid: string },
): Promise<{ readonly id: string; readonly number: number } | null> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const last = await prisma.moment.aggregate({ where: { guildId: data.guildId }, _max: { number: true } })
    try {
      return await prisma.moment.create({
        data: { ...data, number: (last._max.number ?? 0) + 1 },
        select: { id: true, number: true },
      })
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) throw error
      const { guildId, matchId, puuid } = data
      if (await prisma.moment.findUnique({ where: { guildId_matchId_puuid: { guildId, matchId, puuid } } })) return null
    }
  }
  throw new Error('Could not number a moment card.')
}

/** How many of this kind a player had in a server up to this one: the ×2 on a second Thief. */
export const countUpTo = (guildId: string, puuid: string, kind: MomentKey, number: number): Promise<number> =>
  prisma.moment.count({ where: { guildId, puuid, kind, number: { lte: number } } })

export interface CardStyle {
  readonly title: MomentKey | null
  readonly champion: string | null
  /** Riot's number for the skin that champion wears. 0 is the first one. */
  readonly skin: number
  readonly quote: string | null
  readonly frame: FrameKey | null
}

export const PLAIN_CARD: CardStyle = { title: null, champion: null, skin: 0, quote: null, frame: null }

/**
 * How each linked player's card looks in a server, keyed by puuid.
 *
 * A title or a frame is only shown while the account linked now has earned it,
 * so linking a different one does not carry a borrowed one along.
 */
export async function cardStyles(guildId: string, puuid?: string): Promise<ReadonlyMap<string, CardStyle>> {
  const only = puuid ? { puuid } : {}
  const [members, earned, milestones] = await Promise.all([
    prisma.guildMember.findMany({
      where: { guildId, ...only },
      select: { puuid: true, cardTitle: true, cardChampion: true, cardSkin: true, cardQuote: true, cardFrame: true },
    }),
    prisma.moment.findMany({
      where: { guildId, ...only },
      distinct: ['puuid', 'kind'],
      select: { puuid: true, kind: true },
    }),
    prisma.milestone.findMany({ where: { guildId, ...only }, select: { puuid: true, key: true, detail: true } }),
  ])
  const has = new Set(earned.map((moment) => `${moment.puuid}|${moment.kind}`))

  return new Map(
    members.map((member) => {
      const frames = framesUnlocked(milestones.filter((milestone) => milestone.puuid === member.puuid))
      return [
        member.puuid,
        {
          title: member.cardTitle && has.has(`${member.puuid}|${member.cardTitle}`) ? member.cardTitle : null,
          champion: member.cardChampion,
          skin: member.cardChampion ? (member.cardSkin ?? 0) : 0,
          quote: member.cardQuote,
          frame: member.cardFrame && frames.includes(member.cardFrame) ? member.cardFrame : null,
        },
      ]
    }),
  )
}
