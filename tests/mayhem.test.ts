/** `/mayhem` and its Undo, with a server of three linked friends and one who never linked. */
import type { ButtonInteraction, ChatInputCommandInteraction } from 'discord.js'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ added: [] as object[], already: false, open: true }))

const LINKED: Record<string, string> = { u1: 'bibi', u2: 'fumu', u3: 'Graupel' }

vi.mock('../src/env.ts', () => ({ env: {} }))
vi.mock('../src/logger.ts', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() } }))
vi.mock('../src/db.ts', () => ({
  prisma: {
    guildMember: {
      findMany: async ({ where }: { where: { discordUserId: { in: string[] } } }) =>
        where.discordUserId.in.filter((id) => id in LINKED)
          .map((id) => ({ puuid: `p-${id}`, discordUserId: id, player: { gameName: LINKED[id] } })),
      findUnique: async ({ where }: { where: { guildId_discordUserId: { discordUserId: string } } }) => {
        const id = where.guildId_discordUserId.discordUserId
        return id in LINKED ? { puuid: `p-${id}` } : null
      },
    },
  },
}))
vi.mock('../src/sessions/sessions.ts', () => ({
  recordTypedGames: async (_: string, tally: object) => {
    if (state.already) return null
    state.added.push(tally)
    return 'abc123'
  },
  removeTypedGames: async (_: string, puuid: string) => state.open && puuid !== 'p-u3',
}))

const { handleMayhemUndo, mayhem, parseMayhemUndo } = await import('../src/discord/commands/mayhem.ts')

async function type(wins: number, losses: number, user = 'u1', ...friends: string[]) {
  const reply = vi.fn()
  await mayhem.execute({
    guildId: 'g', user: { id: user },
    options: {
      getInteger: (name: string) => (name === 'wins' ? wins : losses),
      getUser: (name: string) => {
        const id = friends[['friend', 'friend_2', 'friend_3', 'friend_4'].indexOf(name)]
        return id ? { id } : null
      },
    },
    reply,
  } as unknown as ChatInputCommandInteraction)
  return reply.mock.calls[0]![0] as { content: string; flags?: number; components?: { toJSON(): unknown }[] }
}

async function undo(user: string, customId = 'mayhem:undo:abc123') {
  const [update, reply] = [vi.fn(), vi.fn()]
  await handleMayhemUndo({ customId, guildId: 'g', user: { id: user }, update, reply } as unknown as ButtonInteraction)
  return { update, reply }
}

beforeEach(() => { Object.assign(state, { added: [], already: false, open: true }) })

describe('/mayhem', () => {
  it('counts the games for everyone in them, once each', async () => {
    const { content, components } = await type(2, 1, 'u1', 'u2', 'u3', 'u2')
    expect(state.added).toEqual([{ queueId: 2400, wins: 2, losses: 1, puuids: ['p-u1', 'p-u2', 'p-u3'] }])
    expect(content).toContain('**3 ARAM: Mayhem games** for bibi, fumu and Graupel · 2–1')
    expect(JSON.stringify(components?.map((row) => row.toJSON()))).toContain('mayhem:undo:abc123')
  })

  it('does not read a losing night back out loud', async () => {
    expect((await type(1, 4, 'u1', 'u2')).content).toContain('· 1 win')
    const { content } = await type(0, 1, 'u1', 'u2')
    expect(content).toContain('**1 ARAM: Mayhem game** for bibi and fumu\n')
    expect(content).not.toMatch(/loss|lost|0/i)
  })

  it('counts only people who linked, and says so without naming the other', async () => {
    const { content } = await type(1, 0, 'u1', 'u2', 'stranger')
    expect(state.added).toMatchObject([{ puuids: ['p-u1', 'p-u2'] }])
    expect(content).toContain('Only linked accounts are counted.')
    expect(content).not.toContain('stranger')
  })

  it.each([
    ['they have not linked', () => type(1, 0, 'stranger', 'u1'), 'Run `/link`'],
    ['nobody with them has', () => type(1, 0, 'u1', 'stranger'), 'has to be linked here too'],
    ['they only named themselves', () => type(1, 0, 'u1', 'u1'), 'has to be linked here too'],
    ['no games were played', () => type(0, 0, 'u1', 'u2'), 'how many you won'],
  ])('tells only them when %s', async (_, run, why) => {
    const { content, flags } = await run()
    expect(content).toContain(why)
    expect(flags).toBeTruthy()
    expect(state.added).toEqual([])
  })

  it('does not count the same games twice when a friend types them in too', async () => {
    state.already = true
    expect(await type(2, 1, 'u2', 'u1')).toMatchObject({ content: 'Someone added those already.' })
  })
})

describe('taking them back out', () => {
  it('works for anyone who was in them', async () => {
    const { update, reply } = await undo('u2')
    expect(update).toHaveBeenCalledWith({ content: 'Taken back out.', components: [] })
    expect(reply).not.toHaveBeenCalled()
  })

  it('does nothing for anyone else, or once the recap is out', async () => {
    expect((await undo('u3')).update).not.toHaveBeenCalled()
    expect((await undo('stranger')).update).not.toHaveBeenCalled()
    state.open = false
    expect((await undo('u1')).reply).toHaveBeenCalled()
  })

  it('answers only to its own button', () => {
    expect(parseMayhemUndo('mayhem:undo:cmabc123')).toBe('cmabc123')
    expect(parseMayhemUndo('stack:next:1')).toBeNull()
  })
})
