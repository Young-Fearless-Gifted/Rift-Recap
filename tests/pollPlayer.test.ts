/**
 * The poll itself, against an in-memory Riot and database: what gets fetched,
 * what may be announced, and when the read-up-to point is allowed to move.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { match as matchOf, participant } from './factories.ts'
import { RiotApiError } from '../src/riot/client.ts'

const ME = 'me'
const HOUR = 60 * 60_000
const now = Date.now()

interface Row { matchId: string; durationS: number; raw: unknown; scoredFor: Set<string> }

const world = vi.hoisted(() => ({
  /** Newest first, as Riot lists them. */
  riotIds: [] as string[],
  startedAt: new Map<string, number>(),
  failing: new Map<string, () => Error>(),
  rows: new Map<string, unknown>(),
  player: { historyCheckedAt: null as Date | null, createdAt: new Date(0), lastMatchAt: null },
  fetched: [] as string[],
  listed: [] as { start?: number; count: number; since?: Date }[],
  /** Who of my friends is linked. */
  memberships: [] as { guildId: string; puuid: string }[],
  processed: [] as { matchId: string; post: boolean }[],
  catchingUp: [] as boolean[],
  /** What happened to a game, in order. */
  steps: [] as string[],
  unsaved: false,
  ranked: [] as string[][],
}))
const rows = world.rows as Map<string, Row>

vi.mock('../src/logger.ts', () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))
const listIds = async (_: string, query: { start?: number; count: number; since?: Date }) => {
  world.listed.push(query)
  const from = query.since?.getTime() ?? 0
  const inWindow = world.riotIds.filter((id) => (world.startedAt.get(id) ?? 0) >= from)
  return inWindow.slice(query.start ?? 0, (query.start ?? 0) + query.count)
}
vi.mock('../src/riot/riot.ts', () => ({
  riot: {
    getRankedMatchIds: listIds,
    getMatchIds: listIds,
    getMatch: async (matchId: string) => {
      world.fetched.push(matchId)
      const fail = world.failing.get(matchId)
      if (fail) throw fail()
      return rawGame(matchId)
    },
    getMatchTimeline: async () => { throw new Error('no timeline') },
  },
}))
vi.mock('../src/db.ts', () => ({
  prisma: {
    player: {
      findUniqueOrThrow: async () => world.player,
      findUnique: async () => world.player,
      updateMany: async () => ({ count: 0 }),
      update: async ({ data }: { data: object }) => Object.assign(world.player, data),
    },
    match: {
      findMany: async ({ where }: { where: { matchId: { in: string[] } } }) =>
        where.matchId.in.flatMap((id) => {
          const row = rows.get(id)
          return row
            ? [{ ...row, performances: row.scoredFor.has(ME) ? [{ puuid: ME }] : [] }]
            : []
        }),
      upsert: async ({ create }: { create: Omit<Row, 'scoredFor'> }) => {
        rows.set(create.matchId, { ...create, scoredFor: new Set() })
        return create
      },
      findUniqueOrThrow: async ({ where }: { where: { matchId: string } }) => rows.get(where.matchId),
    },
    performance: { findMany: async () => [] },
    guildMember: { findMany: async () => world.memberships },
  },
}))
vi.mock('../src/matches/performances.ts', () => ({
  recordPerformances: async (matchId: string) => {
    rows.get(matchId)?.scoredFor.add(ME)
    return 1
  },
}))
vi.mock('../src/matches/processMatch.ts', () => ({
  processMatch: async (matchId: string, _: unknown, { post }: { post: boolean }) => {
    world.processed.push({ matchId, post })
    world.steps.push('report')
  },
}))
vi.mock('../src/features/alerts.ts', () => ({
  recordEarned: async (_: string, __: unknown, { catchingUp }: { catchingUp: boolean }) => {
    if (world.unsaved) throw new Error('no database')
    world.catchingUp.push(catchingUp)
    world.steps.push('written')
    return []
  },
  announce: async () => { world.steps.push('announced') },
}))
vi.mock('../src/features/rank.ts', () => ({
  refreshRanksOf: async (puuids: string[]) => { world.ranked.push(puuids) },
}))

const { importGame, pollPlayer } = await import('../src/matches/ingest.ts')

const QUEUES: Record<string, number> = { arena: 1700, normal: 400, custom: 0 }

function rawGame(matchId: string, queueId = QUEUES[matchId.replace(/\d+$/, '')] ?? 420) {
  const match = matchOf([
    participant({ puuid: ME, teamId: 100 }), participant({ puuid: 'friend', teamId: 100 }),
    participant({ puuid: 'rival', teamId: 200 }),
  ])
  const start = world.startedAt.get(matchId) ?? now
  return {
    ...match,
    metadata: { matchId },
    info: { ...match.info, queueId, gameDuration: 1_800, gameCreation: start, gameStartTimestamp: start },
  }
}

/** `count` games, newest `hoursAgo` back and one every hour before that. */
function played(count: number, hoursAgo: number, prefix = 'g'): string[] {
  const ids = Array.from({ length: count }, (_, i) => `${prefix}${count - i}`)
  ids.forEach((id, i) => world.startedAt.set(id, now - (hoursAgo + i) * HOUR))
  world.riotIds = [...world.riotIds, ...ids]
  return ids
}

beforeEach(() => {
  rows.clear()
  world.riotIds = []
  world.memberships = []
  world.unsaved = false
  world.startedAt.clear()
  world.failing.clear()
  for (const list of [world.fetched, world.listed, world.processed, world.catchingUp, world.ranked, world.steps]) list.length = 0
  Object.assign(world.player, {
    historyCheckedAt: null, createdAt: new Date(now - 30 * 24 * HOUR), lastMatchAt: null,
  })
})

describe('polling after time offline', () => {
  it('recovers every game, not only the last five', async () => {
    const ids = played(16, 5)
    const { newMatchIds } = await pollPlayer(ME)
    expect(newMatchIds).toEqual([...ids].reverse())
    expect(world.player.historyCheckedAt).toBeInstanceOf(Date)
  })

  it('reads past the first hundred', async () => {
    played(130, 5)
    expect((await pollPlayer(ME)).newMatchIds).toHaveLength(130)
    expect(world.listed.map((query) => query.start)).toEqual([0, 100])
  })

  it('fetches no game when there is nothing new', async () => {
    played(16, 5)
    await pollPlayer(ME)
    world.fetched.length = world.listed.length = 0
    expect((await pollPlayer(ME)).newMatchIds).toEqual([])
    expect(world.listed).toHaveLength(1)
    expect(world.fetched).toEqual([])
  })

  it('reads each rank once for the whole catch-up', async () => {
    played(16, 5)
    await pollPlayer(ME)
    expect(world.ranked).toHaveLength(1)
  })
})

describe('when a game cannot be fetched', () => {
  const broken = (status: number) => () => new RiotApiError(status, '/match', '')

  it('still stores the others, and tries the failed one again', async () => {
    played(4, 48)
    world.failing.set('g2', broken(503))
    expect((await pollPlayer(ME)).newMatchIds).toEqual(['g1', 'g3', 'g4'])
    expect(world.player.historyCheckedAt).toBeNull()

    world.failing.clear()
    expect((await pollPlayer(ME)).newMatchIds).toEqual(['g2'])
    expect(world.player.historyCheckedAt).toBeInstanceOf(Date)
  })

  it('is not held up for good by a game Riot no longer has', async () => {
    played(3, 48)
    world.failing.set('g2', broken(404))
    await pollPlayer(ME)
    expect(world.player.historyCheckedAt).toBeInstanceOf(Date)
  })

  it('stops at once when the key is refused, without moving on', async () => {
    played(3, 48)
    for (const id of ['g1', 'g2', 'g3']) world.failing.set(id, broken(403))
    await expect(pollPlayer(ME)).rejects.toThrow('403')
    expect(world.fetched).toEqual(['g1'])
    expect(world.player.historyCheckedAt).toBeNull()
  })
})

describe('what may be announced', () => {
  it('scores a game stored through a friend without fetching or posting it', async () => {
    played(1, 1)
    rows.set('g1', { matchId: 'g1', durationS: 1_800, raw: rawGame('g1'), scoredFor: new Set() })
    expect((await pollPlayer(ME)).newMatchIds).toEqual([])
    expect(world.fetched).toEqual([])
    expect(world.processed).toEqual([{ matchId: 'g1', post: false }])
  })

  it('posts nothing when reading history on /link, and leaves the read point alone', async () => {
    played(30, 1)
    expect((await pollPlayer(ME, { latest: 20, post: false })).newMatchIds).toHaveLength(20)
    expect(world.processed.every((game) => !game.post)).toBe(true)
    expect(world.player.historyCheckedAt).toBeNull()
  })
})

it('writes down what a game earned, then posts the report, then the rest', async () => {
  played(1, 1)
  await pollPlayer(ME)
  // The report shows the cards, so they have to be there first.
  expect(world.steps).toEqual(['written', 'report', 'announced'])
})

it('still posts the report when what the game earned could not be saved', async () => {
  played(1, 1)
  world.unsaved = true
  await pollPlayer(ME)
  expect(world.steps).toEqual(['report', 'announced'])
})

describe('games that are not ranked', () => {
  const linked = (...puuids: string[]) => puuids.map((puuid) => ({ guildId: 'g', puuid }))

  it.each(['normal', 'arena'])('are kept and reported when a linked friend was on the team: %s', async (mode) => {
    const [id] = played(1, 1, mode)
    world.memberships = linked(ME, 'friend')
    expect((await pollPlayer(ME)).newMatchIds).toEqual([id])
    expect(world.processed).toEqual([{ matchId: id, post: true }])
  })

  it('are not kept when played alone, or against a friend, and not fetched twice', async () => {
    for (const [n, memberships] of [linked(ME), linked(ME, 'rival')].entries()) {
      world.riotIds = []
      const [id] = played(1, 1, `normal${n}`)
      world.memberships = memberships
      await pollPlayer(ME)
      await pollPlayer(ME)
      expect(rows.has(id!)).toBe(false)
      expect(world.fetched.filter((fetched) => fetched === id)).toHaveLength(1)
    }
  })

  it('are never kept from a custom lobby, whoever was in it', async () => {
    played(1, 1, 'custom')
    world.memberships = linked(ME, 'friend')
    expect((await pollPlayer(ME)).newMatchIds).toEqual([])
  })

  it('never have Riot asked for ranks, however old', async () => {
    played(1, 20, 'normal')
    world.memberships = linked(ME, 'friend')
    await pollPlayer(ME)
    expect(world.ranked).toEqual([])
  })
})

describe('adding a game from before the bot was watching', () => {
  beforeEach(() => { world.memberships = [ME, 'friend'].map((puuid) => ({ guildId: 'g', puuid })) })

  it('stores one friends played together, without a post', async () => {
    const [id] = played(1, 900 * 24, 'normal')
    expect(await importGame(id!)).toBe(true)
    expect(rows.has(id!)).toBe(true)
    expect(world.processed).toEqual([{ matchId: id, post: false }])
  })

  it('leaves ranked ones to /link, because every stat comes from those', async () => {
    const [id] = played(1, 900 * 24)
    expect(await importGame(id!)).toBe(false)
    expect(rows.has(id!)).toBe(false)
  })
})

it('says the history has holes until the last game of a catch-up is in', async () => {
  played(3, 48)
  await pollPlayer(ME)
  expect(world.catchingUp).toEqual([true, true, false])
})
