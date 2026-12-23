import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DonnieView, ProfileView } from '../src/discord/embeds.ts'

const env = vi.hoisted(() => ({ REPORT_STYLE: 'container' as 'container' | 'embed' }))
vi.mock('../src/env.ts', () => ({ env }))
vi.mock('../src/logger.ts', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

const { renderDonnie, renderProfile } = await import('../src/discord/render/index.ts')
const { replyOptions } = await import('../src/discord/poster.ts')
const { nextRungs } = await import('../src/features/alertRules.ts')
const { MOMENT_KEYS } = await import('../src/features/momentRules.ts')
const { roadToGold, soloForm } = await import('../src/features/goldRules.ts')

const PRIVATE = 'https://recap.example/s/secret-token/profile/puuid'

const view = (overrides: Partial<ProfileView> = {}): ProfileView => ({
  gameName: 'Two-Word Name', tagLine: 'NA1', title: 'UNTOUCHABLE', champion: 'Riven', quote: 'one more game',
  rank: 'Gold II · 44 LP',
  collection: MOMENT_KEYS.map((kind) => ({ kind, count: kind === 'UNTOUCHABLE' ? 2 : 0 })),
  quests: nextRungs({ games: 54, mvps: 4, championsWonOn: 11 }),
  opggUrl: 'https://op.gg/x', pictureUrl: PRIVATE,
  ...overrides,
})

const answer = (body: string, type: string, status = 200) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status, headers: { 'content-type': type } })))

beforeEach(() => {
  env.REPORT_STYLE = 'container'
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('/profile', () => {
  it('sends the picture as a file, and never the private address it came from', async () => {
    answer('png', 'image/png')
    const reply = replyOptions(await renderProfile(view()))
    const sent = JSON.stringify(reply.components?.map((row) => (row as { toJSON(): unknown }).toJSON()))

    expect(reply.files).toEqual([{ name: 'card.png', attachment: Buffer.from('png') }])
    expect(sent).toContain('attachment://card.png')
    expect(sent).toContain('Two-Word Name’s player card. Untouchable. “one more game”')
    expect(sent).not.toContain('secret-token')
  })

  it.each([
    ['the site is down', () => vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('down'))))],
    ['the site has no such card', () => answer('Not found', 'text/plain', 404)],
    ['the site answers with a page', () => answer('<html>', 'text/html')],
  ])('says it in words when %s', async (_, arrange) => {
    arrange()
    const post = await renderProfile(view())
    const sent = post.kind === 'container' ? JSON.stringify(post.container.toJSON()) : ''

    expect(post).not.toHaveProperty('files')
    expect(sent).toContain('1 of 9')
    expect(sent).toContain('Untouchable ×2')
    expect(sent).toContain('Get 5 MVPs · 4/5')
  })

  it('asks for no picture when the page is off or embeds are chosen', async () => {
    answer('png', 'image/png')
    await renderProfile(view({ pictureUrl: null }))
    env.REPORT_STYLE = 'embed'
    expect((await renderProfile(view())).kind).toBe('embed')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('tells someone with no cards how to get one', async () => {
    const post = await renderProfile(view({
      pictureUrl: null, title: null, quote: null, rank: null,
      collection: MOMENT_KEYS.map((kind) => ({ kind, count: 0 })),
    }))
    expect(post.kind === 'container' && JSON.stringify(post.container.toJSON())).toContain('0 of 9')
  })
})

describe('/donnie', () => {
  const game = { champion: 'Yasuo', win: true, kills: 7, deaths: 4, assists: 7, score: 5.6, startedAt: new Date(0) }
  const donnie: DonnieView = {
    gameName: 'Sample', tagLine: 'NA1', champion: 'Yasuo',
    road: roadToGold([{ tier: 'SILVER', division: 'I', lp: 58, capturedAt: new Date(0) }]),
    form: soloForm([game, game]), games: [{ ...game, championTag: 'Yasuo' }, { ...game, championTag: 'Yasuo' }],
    opggUrl: 'https://op.gg/x', pictureUrl: PRIVATE,
  }

  it('is a picture too, with the climb in its description and no private address', async () => {
    answer('png', 'image/png')
    const post = await renderDonnie(donnie)
    const sent = post.kind === 'container' ? JSON.stringify(post.container.toJSON()) : ''

    expect(post).toMatchObject({ files: [{ name: 'card.png' }] })
    expect(sent).toContain('Donnie is 42 LP from Gold. Sample, Silver I, 58 LP. 2 wins in 2')
    expect(sent).not.toContain('secret-token')
  })

  it('is said in words when there is no picture', async () => {
    answer('Not found', 'text/plain', 404)
    vi.mocked(fetch).mockRejectedValueOnce(new Error('down'))
    const post = await renderDonnie(donnie)
    expect(post.kind === 'container' && JSON.stringify(post.container.toJSON())).toContain('# 42 LP TO GOLD')
  })
})
