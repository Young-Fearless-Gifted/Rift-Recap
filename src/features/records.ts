/**
 * Server hall of fame.
 *
 * Records are bests only — there is no key here for a worst anything, and a
 * broken record names the new holder and the number it beat, never the player
 * it was taken from.
 *
 * The new holder is written before the caller announces it, so a record
 * announces once even if the same match is processed twice.
 */
import { prisma } from '../db.ts'
import type { Prisma } from '../generated/client.ts'
import { RANKED_GAME } from '../matches/squad.ts'
import {
  CAREER_RECORDS,
  RECORD_LABELS,
  beatsRecord,
  careerRecordDate,
  currentWinStreak,
  firstToMost,
  firstToStreak,
  longestWinStreak,
  type RecordKey,
} from './alertRules.ts'

export { RECORD_LABELS, type RecordKey }

export interface BrokenRecord {
  readonly key: RecordKey
  readonly puuid: string
  readonly value: number
  readonly matchId: string | null
  /** The number it beat, or null if nobody held this record yet. */
  readonly previous: number | null
  /** True when somebody else held it until now. Never says who. */
  readonly newHolder: boolean
}

export interface RecordHolder {
  readonly key: RecordKey
  readonly puuid: string
  readonly gameName: string
  readonly value: number
  /** When the game that set it was played. */
  readonly setAt: Date
  /** What they played in the game that set it. Null for a record with no game. */
  readonly champion: string | null
}

/** Every record someone still linked in this server holds. */
export async function currentRecords(guildId: string): Promise<RecordHolder[]> {
  const rows = await prisma.serverRecord.findMany({
    where: { guildId, player: { memberships: { some: { guildId } } } },
    include: { player: { select: { gameName: true } }, match: { select: { startedAt: true } } },
  })

  const games = await prisma.performance.findMany({
    where: {
      OR: rows.flatMap((row) => (row.matchId ? [{ matchId: row.matchId, puuid: row.puuid }] : [])),
    },
    select: { matchId: true, puuid: true, champion: true },
  })
  const championOf = new Map(games.map((game) => [`${game.matchId}|${game.puuid}`, game.champion]))

  const career = rows.filter((row) => CAREER_RECORDS.includes(row.recordKey as RecordKey))
  const history = await prisma.performance.findMany({
    where: { puuid: { in: career.map((row) => row.puuid) }, match: RANKED_GAME },
    orderBy: { match: { startedAt: 'asc' } },
    select: { puuid: true, win: true, isMvp: true, match: { select: { startedAt: true } } },
  })
  const gamesOf = (puuid: string) =>
    history
      .filter((game) => game.puuid === puuid)
      .map(({ win, isMvp, match }) => ({ win, isMvp, startedAt: match.startedAt }))

  return rows.map((row) => {
    const key = row.recordKey as RecordKey
    const reachedAt = CAREER_RECORDS.includes(key)
      ? careerRecordDate(key, row.value, gamesOf(row.puuid))
      : row.match?.startedAt
    return {
      key,
      puuid: row.puuid,
      gameName: row.player.gameName,
      value: row.value,
      setAt: reachedAt ?? row.setAt,
      champion: row.matchId ? (championOf.get(`${row.matchId}|${row.puuid}`) ?? null) : null,
    }
  })
}

interface Candidate {
  readonly key: RecordKey
  readonly puuid: string
  readonly value: number
  readonly matchId: string | null
}

/**
 * Records this match put in reach, for the players linked in this server.
 *
 * Only this server's members are considered: a record belongs to the server,
 * so a stranger in the lobby can never set one.
 */
async function candidatesFor(
  guildId: string,
  matchId: string,
  catchingUp: boolean,
): Promise<Candidate[]> {
  const members = await prisma.guildMember.findMany({ where: { guildId }, select: { puuid: true } })
  const puuids = members.map((member) => member.puuid)
  if (puuids.length === 0) return []

  const performances = await prisma.performance.findMany({
    where: { matchId, puuid: { in: puuids }, match: RANKED_GAME },
    select: {
      puuid: true,
      score: true,
      kills: true,
      assists: true,
      damageToChampions: true,
      visionScore: true,
      csPerMinute: true,
      objectiveTakedowns: true,
    },
  })

  const candidates: Candidate[] = []

  for (const performance of performances) {
    // Bests from this one game.
    const fromThisGame: readonly (readonly [RecordKey, number])[] = [
      ['HIGHEST_SCORE', performance.score],
      ['MOST_KILLS', performance.kills],
      ['MOST_ASSISTS', performance.assists],
      ['MOST_DAMAGE', performance.damageToChampions],
      ['HIGHEST_VISION', performance.visionScore],
      ['BEST_CS_PER_MIN', performance.csPerMinute],
      ['MOST_OBJECTIVES', performance.objectiveTakedowns],
    ]
    for (const [key, value] of fromThisGame) {
      candidates.push({ key, puuid: performance.puuid, value, matchId })
    }

    // Career totals, so they are not tied to one match. These are the ones
    // that only climb: a player who keeps playing keeps the games record
    // moving, which is the point of having it.
    const history = await prisma.performance.findMany({
      where: { puuid: performance.puuid, match: RANKED_GAME },
      orderBy: { match: { startedAt: 'asc' } },
      select: { matchId: true, win: true, isMvp: true },
    })

    // A recovered game can land in the middle of their history and join two
    // runs of wins into one, so the streak they are on now is not the answer.
    const results = history.map((row) => row.win)
    const isLatest = history.at(-1)?.matchId === matchId

    // With games still to come, a loss that is not in yet joins the wins on
    // either side of it: linking once set a streak of seven that was a six.
    const streak = isLatest ? currentWinStreak(results) : longestWinStreak(results)

    const career: readonly (readonly [RecordKey, number])[] = [
      ['LONGEST_WIN_STREAK', catchingUp ? 0 : streak],
      ['MOST_MVPS', history.filter((row) => row.isMvp).length],
      ['MOST_GAMES', history.length],
    ]
    for (const [key, value] of career) {
      candidates.push({ key, puuid: performance.puuid, value, matchId: null })
    }
  }

  return candidates
}

/**
 * Update any record this match broke and return what changed.
 *
 * Writes first, so the caller's announcement can never run twice for the same
 * record. A record is only taken on a strictly better number, so re-processing
 * a match is a no-op.
 */
export async function checkRecords(
  guildId: string,
  matchId: string,
  options: { readonly catchingUp?: boolean } = {},
): Promise<BrokenRecord[]> {
  const candidates = await candidatesFor(guildId, matchId, options.catchingUp ?? false)
  const broken: BrokenRecord[] = []

  // Best candidate per key first, so one match cannot announce the same record twice.
  const bestByKey = new Map<RecordKey, Candidate>()
  for (const candidate of candidates) {
    const held = bestByKey.get(candidate.key)
    if (!held || candidate.value > held.value) bestByKey.set(candidate.key, candidate)
  }

  for (const [key, candidate] of bestByKey) {
    if (candidate.value <= 0) continue

    const current = await prisma.serverRecord.findUnique({
      where: { guildId_recordKey: { guildId, recordKey: key } },
      select: { value: true, puuid: true },
    })
    if (!beatsRecord(current, candidate)) continue

    await prisma.serverRecord.upsert({
      where: { guildId_recordKey: { guildId, recordKey: key } },
      create: {
        guildId,
        recordKey: key,
        puuid: candidate.puuid,
        matchId: candidate.matchId,
        value: candidate.value,
      },
      update: {
        puuid: candidate.puuid,
        matchId: candidate.matchId,
        value: candidate.value,
        setAt: new Date(),
      },
    })

    broken.push({
      key,
      puuid: candidate.puuid,
      value: candidate.value,
      matchId: candidate.matchId,
      previous: current?.value ?? null,
      newHolder: current !== null && current.puuid !== candidate.puuid,
    })
  }

  return broken
}

/** Work out again the records that can come down: two from scores, and the win streak. */
export async function rebuildScoreRecords(): Promise<void> {
  const guilds = await prisma.guild.findMany({ select: { id: true } })
  for (const guild of guilds) {
    await prisma.$transaction(async (tx) => {
      const where = { player: { memberships: { some: { guildId: guild.id } } }, match: RANKED_GAME }
      // Two friends can reach the same number in the same game. The better game takes it.
      const inOrder = [
        { match: { startedAt: 'asc' } }, { matchId: 'asc' }, { score: 'desc' }, { puuid: 'asc' },
      ] satisfies Prisma.PerformanceOrderByWithRelationInput[]
      const highScore = await tx.performance.findFirst({
        where: { ...where, score: { gt: 0 } },
        orderBy: [{ score: 'desc' }, { match: { startedAt: 'asc' } }, { puuid: 'asc' }, { matchId: 'asc' }],
        select: { puuid: true, matchId: true, score: true },
      })
      const mvpGames = await tx.performance.findMany({
        where: { ...where, isMvp: true },
        orderBy: inOrder,
        select: { puuid: true },
      })
      const mostMvps = firstToMost(mvpGames.map((game) => game.puuid))
      const results = await tx.performance.findMany({
        where,
        orderBy: inOrder,
        select: { puuid: true, win: true },
      })
      const streak = firstToStreak(results)

      const candidates: readonly { key: RecordKey; result: Omit<Candidate, 'key'> | null }[] = [
        { key: 'HIGHEST_SCORE', result: highScore
          ? { puuid: highScore.puuid, matchId: highScore.matchId, value: highScore.score }
          : null },
        { key: 'MOST_MVPS', result: mostMvps
          ? { ...mostMvps, matchId: null }
          : null },
        { key: 'LONGEST_WIN_STREAK', result: streak ? { ...streak, matchId: null } : null },
      ]
      for (const { key, result } of candidates) {
        const identifier = { guildId: guild.id, recordKey: key }
        if (!result) {
          await tx.serverRecord.deleteMany({ where: identifier })
          continue
        }
        const { puuid, matchId, value } = result
        const held = await tx.serverRecord.findUnique({ where: { guildId_recordKey: identifier } })
        if (held?.puuid === puuid && held.matchId === matchId && held.value === value) continue
        await tx.serverRecord.upsert({
          where: { guildId_recordKey: identifier },
          create: { ...identifier, puuid, matchId, value },
          update: { puuid, matchId, value, setAt: new Date() },
        })
      }
    })
  }
}
