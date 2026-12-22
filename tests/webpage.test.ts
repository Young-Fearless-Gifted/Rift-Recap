import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ guild: null as null | { webToken: string | null; name?: string } }))

vi.mock('../src/env.ts', () => ({ env: { WEB_BASE_URL: 'https://recap.example' } }))
vi.mock('../src/db.ts', () => ({
  prisma: {
    guild: {
      findUnique: async () => state.guild,
      upsert: async ({ update }: { update: { webToken: string } }) => { state.guild = { ...update } },
      updateMany: async () => { if (state.guild) state.guild.webToken = null },
    },
  },
}))

const { webpage } = await import('../src/discord/commands/webpage.ts')

/** Runs the command and returns the text of its reply. */
async function run(action: string | null): Promise<string> {
  const replies: string[] = []
  const reply = async (message: string | { content: string }) => {
    replies.push(typeof message === 'string' ? message : message.content)
  }
  await webpage.execute({
    guildId: 'g', guild: { name: 'Friends' }, deferReply: async () => undefined,
    options: { getString: () => action }, reply, editReply: reply,
  } as unknown as Parameters<typeof webpage.execute>[0])
  return replies[0] ?? ''
}

const linkIn = (reply: string): string | undefined => reply.split('\n')[0]

describe('/webpage', () => {
  beforeEach(() => { state.guild = null })

  it('makes a long random link in the shape the page accepts', async () => {
    expect(linkIn(await run(null))).toMatch(/^https:\/\/recap\.example\/s\/[\w-]{32}$/)
  })

  it('gives the same link again until it is replaced', async () => {
    const first = linkIn(await run(null))
    expect(linkIn(await run(null))).toBe(first)
    expect(linkIn(await run('replace'))).not.toBe(first)
  })

  it('turns the page off, and a later link is a new one', async () => {
    const first = linkIn(await run(null))
    await run('off')
    expect(state.guild?.webToken).toBeNull()
    expect(linkIn(await run(null))).not.toBe(first)
  })

  it('is for people who manage the server', () => {
    expect(webpage.data.toJSON().default_member_permissions).toBe('32')
  })
})
