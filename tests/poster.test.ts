import { ContainerBuilder, EmbedBuilder, PermissionFlagsBits, TextDisplayBuilder, type Client } from 'discord.js'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../src/logger.ts', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

const { cheersOn, post, setPosterClient } = await import('../src/discord/poster.ts')

const { AttachFiles, ReadMessageHistory } = PermissionFlagsBits
const channel = { denied: [] as bigint[], sent: [] as Record<string, unknown>[], reactions: [] as string[] }

/** Just enough of a Discord channel to send to. */
const send = vi.fn(async (message: Record<string, unknown>) => {
  channel.sent.push(message)
  return { id: `m${channel.sent.length}`, react: async (emoji: string) => { channel.reactions.push(emoji) } }
})
const fetchMessage = vi.fn()
setPosterClient({
  channels: {
    fetch: async () => ({
      isTextBased: () => true, isSendable: () => true, isDMBased: () => false, client: { user: {} },
      permissionsFor: () => ({ has: (flag: bigint) => !channel.denied.includes(flag) }),
      messages: { fetch: fetchMessage }, send,
    }),
  },
} as unknown as Client)

const picture = () => ({
  kind: 'container' as const,
  container: new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent('a picture')),
  files: [{ name: 'card.png', attachment: Buffer.from('png') }],
  words: async () => ({ kind: 'embed' as const, embed: new EmbedBuilder().setTitle('in words') }),
})

beforeEach(() => {
  channel.denied = []
  channel.sent = []
  channel.reactions = []
})

describe('posting', () => {
  it('sends a picture with its file, and starts the reactions off when asked', async () => {
    expect(await post('c', picture(), { cheer: true })).toBe('m1')
    expect(channel.sent[0]).toMatchObject({ files: [{ name: 'card.png' }] })
    expect(channel.reactions).toEqual(['🔥'])
  })

  it('says it in words where the bot may not attach files, instead of losing it', async () => {
    channel.denied = [AttachFiles]
    expect(await post('c', picture())).toBe('m1')
    expect(channel.sent).toHaveLength(1)
    expect(JSON.stringify(channel.sent[0])).toContain('in words')
  })

  it('replies to the report it belongs to, unless that would have Discord refuse it', async () => {
    await post('c', picture(), { replyTo: 'report' })
    expect(channel.sent[0]).toMatchObject({ reply: { messageReference: 'report', failIfNotExists: false } })
    channel.denied = [ReadMessageHistory]
    await post('c', picture(), { replyTo: 'report' })
    expect(channel.sent[1]).not.toHaveProperty('reply')
  })

  it('is over with null, not an error, when Discord says no', async () => {
    send.mockRejectedValueOnce(new Error('Missing Access'))
    expect(await post('c', picture())).toBeNull()
  })
})

describe('counting cheers', () => {
  const users = (...people: { id: string; bot?: boolean }[]) => ({ users: { fetch: async () => new Map(people.map((user) => [user.id, user])) } })

  it('counts each person once, and never the bot', async () => {
    fetchMessage.mockResolvedValueOnce({ reactions: { cache: new Map([
      ['🔥', users({ id: 'a' }, { id: 'b' }, { id: 'bot', bot: true })], ['👏', users({ id: 'a' })],
    ]) } })
    expect(await cheersOn('c', 'm')).toEqual(new Set(['a', 'b']))
  })

  it('has no answer for a post somebody deleted', async () => {
    fetchMessage.mockRejectedValueOnce(new Error('Unknown Message'))
    expect(await cheersOn('c', 'm')).toBeNull()
  })
})
