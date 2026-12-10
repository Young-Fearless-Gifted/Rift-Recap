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
import {
  RECORD_LABELS,
  beatsRecord,
  currentWinStreak,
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
}

export interface RecordHolder {
  readonly key: RecordKey
  readonly puuid: string
  readonly gameName: string
  readonly value: number
  readonly setAt: Date
}

/** Every record this server has a holder for, for `/records`. */
export async function currentRecords(guildId: string): Promise<RecordHolder[]> {
  const rows = await prisma.serverRecord.findMany({
    where: { guildId },
    include: { player: { select: { gameName: true } } },
  })

  return rows.map((row) => ({
    key: row.recordKey as RecordKey,
    puuid: row.puuid,
    gameName: row.player.gameName,
    value: row.value,
    setAt: row.setAt,
  }))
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
async function candidatesFor(guildId: string, matchId: string): Promise<Candidate[]> {
  const members = await prisma.guildMember.findMany({ where: { guildId }, select: { puuid: true } })
  const puuids = members.map((member) => member.puuid)
  if (puuids.length === 0) return []

  const performances = await prisma.performance.findMany({
    where: { matchId, puuid: { in: puuids } },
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
      where: { puuid: performance.puuid },
      orderBy: { match: { startedAt: 'asc' } },
      select: { win: true, isMvp: true },
    })

    const career: readonly (readonly [RecordKey, number])[] = [
      ['LONGEST_WIN_STREAK', currentWinStreak(history.map((row) => row.win))],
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
export async function checkRecords(guildId: string, matchId: string): Promise<BrokenRecord[]> {
  const candidates = await candidatesFor(guildId, matchId)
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
      select: { value: true },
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
    })
  }

  return broken
}
