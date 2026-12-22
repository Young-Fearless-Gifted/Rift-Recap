import { ContainerBuilder, EmbedBuilder, TextDisplayBuilder } from 'discord.js'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  env: { WEB_BASE_URL: 'https://recap.example' as string | undefined },
  webToken: 'token' as string | null,
  down: false,
}))

vi.mock('../src/env.ts', () => ({ env: state.env }))
vi.mock('../src/logger.ts', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))
vi.mock('../src/db.ts', () => ({
  prisma: {
    guild: {
      findUnique: async () => {
        if (state.down) throw new Error('no database')
        return { webToken: state.webToken }
      },
    },
  },
}))

const { withBoardLink } = await import('../src/discord/boardLink.ts')
const { MAX_COMPONENTS, countComponents, opggRow } = await import('../src/discord/render/container.ts')

const card = (lines = 1) => {
  const container = new ContainerBuilder()
  for (let n = 0; n < lines; n += 1) {
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(`line ${n}`))
  }
  return { kind: 'container' as const, container }
}

describe('the web page button', () => {
  beforeEach(() => {
    state.env.WEB_BASE_URL = 'https://recap.example'
    state.webToken = 'token'
    state.down = false
  })

  it('opens the page at the matching section', async () => {
    const post = card()
    await withBoardLink('g', 'records', post)
    expect(JSON.stringify(post.container.toJSON())).toContain('https://recap.example/s/token#records')
  })

  it('opens a profile at that player’s card, whatever is in their name', async () => {
    const post = card()
    await withBoardLink('g', { gameName: 'Two Word Name', tagLine: 'NA9' }, post)
    expect(JSON.stringify(post.container.toJSON())).toContain('#card-two-word-name-na9')
  })

  it('shares a row with the OP.GG button', async () => {
    const post = card()
    post.container.addActionRowComponents(opggRow('https://op.gg/x'))
    await withBoardLink('g', 'cards', post)

    const rows = post.container.toJSON().components.filter((child) => child.type === 1)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ components: [{ url: 'https://op.gg/x' }, { label: 'See the player cards' }] })
  })

  it('goes under an embed too', async () => {
    const post = await withBoardLink('g', 'week', { kind: 'embed', embed: new EmbedBuilder() })
    expect(post.kind === 'embed' && post.components).toHaveLength(1)
  })

  it('is left off a card with no room, rather than breaking it', async () => {
    const full = card(MAX_COMPONENTS - 2)
    await withBoardLink('g', 'games', full)
    expect(countComponents(full.container.toJSON())).toBe(MAX_COMPONENTS - 1)
  })

  it('is not there when the page is off, unset or unreachable', async () => {
    const untouched = async () => {
      const post = card()
      await withBoardLink('g', 'games', post)
      expect(post.container.toJSON().components).toHaveLength(1)
    }

    state.webToken = null
    await untouched()
    state.webToken = 'token'
    state.down = true
    await untouched()
    state.down = false
    state.env.WEB_BASE_URL = undefined
    await untouched()
  })
})
