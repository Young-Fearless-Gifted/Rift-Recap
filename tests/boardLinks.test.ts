import { readFileSync, readdirSync } from 'node:fs'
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

const { withBoardButton, withBoardLine, withBoardLink } = await import('../src/discord/boardLink.ts')
const { MAX_COMPONENTS, countComponents, opggRow } = await import('../src/discord/render/container.ts')

const card = (lines = 1) => {
  const container = new ContainerBuilder()
  for (let n = 0; n < lines; n += 1) {
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(`line ${n}`))
  }
  return { kind: 'container' as const, container }
}

beforeEach(() => {
  state.env.WEB_BASE_URL = 'https://recap.example'
  state.webToken = 'token'
  state.down = false
})

describe('the web page button', () => {
  it('opens the page at the matching section', async () => {
    const post = card()
    await withBoardButton('g', 'records', post)
    expect(JSON.stringify(post.container.toJSON())).toContain('https://recap.example/s/token#records')
  })

  it('opens a profile at that player’s card, whatever is in their name', async () => {
    const post = card()
    await withBoardButton('g', { gameName: 'Two Word Name', tagLine: 'NA9' }, post)
    expect(JSON.stringify(post.container.toJSON())).toContain('#card-two-word-name-na9')
  })

  it('shares a row with the OP.GG button', async () => {
    const post = card()
    post.container.addActionRowComponents(opggRow('https://op.gg/x'))
    await withBoardButton('g', 'cards', post)

    const rows = post.container.toJSON().components.filter((child) => child.type === 1)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ components: [{ url: 'https://op.gg/x' }, { label: 'See the player cards' }] })
  })

  it('goes under an embed too', async () => {
    const post = await withBoardButton('g', 'week', { kind: 'embed', embed: new EmbedBuilder() })
    expect(post.kind === 'embed' && post.components).toHaveLength(1)
  })

  it('is left off a card with no room, rather than breaking it', async () => {
    const full = card(MAX_COMPONENTS - 2)
    await withBoardButton('g', 'games', full)
    expect(countComponents(full.container.toJSON())).toBe(MAX_COMPONENTS - 1)
  })
})

describe('the small link under a command', () => {
  const line = '-# 🌐 [See the duos](<https://recap.example/s/token#duos>)'

  it('is the last thing on the card, under its buttons', async () => {
    const post = card()
    post.container.addActionRowComponents(opggRow('https://op.gg/x'))
    await withBoardLink('g', 'duos', post)
    expect(post.container.toJSON().components.at(-1)).toMatchObject({ content: line })
  })

  it('ends a plain text reply and an embed too', async () => {
    expect(await withBoardLine('g', 'duos', 'Checking 3 accounts now.')).toBe(`Checking 3 accounts now.\n${line}`)

    const embed = new EmbedBuilder().setDescription('stats')
    await withBoardLink('g', 'duos', { kind: 'embed', embed })
    expect(embed.data.description).toBe(`stats\n\n${line}`)
  })

  it('is left off a card that is already full', async () => {
    const full = card(MAX_COMPONENTS - 1)
    await withBoardLink('g', 'duos', full)
    expect(countComponents(full.container.toJSON())).toBe(MAX_COMPONENTS)
  })
})

describe('with no page to link to', () => {
  const untouched = async () => {
    const [button, link] = [card(), card()]
    await withBoardButton('g', 'games', button)
    await withBoardLink('g', 'games', link)
    expect(button.container.toJSON().components).toHaveLength(1)
    expect(link.container.toJSON().components).toHaveLength(1)
    expect(await withBoardLine('g', 'games', 'done')).toBe('done')
  }

  it('leaves the message alone when the page is off', async () => {
    state.webToken = null
    await untouched()
  })

  it('leaves the message alone when the database is unreachable', async () => {
    state.down = true
    await untouched()
  })

  it('leaves the message alone when the bot has no page address', async () => {
    state.env.WEB_BASE_URL = undefined
    await untouched()
  })
})

/** So a command added later cannot forget it. `/webpage` answers with the link itself, and `/profile` with a button. */
describe('every command', () => {
  it.each(readdirSync('src/discord/commands').filter((file) => !['index.ts', 'webpage.ts'].includes(file)))(
    '%s ends with a link to the page',
    (file) => {
      expect(readFileSync(`src/discord/commands/${file}`, 'utf8')).toMatch(/await withBoard(Line|Link|Button)\(/)
    },
  )
})
