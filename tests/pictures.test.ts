import { EmbedBuilder } from 'discord.js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DonnieView, ProfileView, SessionRecapView, StackView } from '../src/discord/embeds.ts'
import type { LastGame } from '../src/features/lastGame.ts'

const env = vi.hoisted(() => ({ REPORT_STYLE: 'container' as 'container' | 'embed' }))
vi.mock('../src/env.ts', () => ({ env }))
vi.mock('../src/logger.ts', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

const { renderDonnie, renderProfile, withPicture } = await import('../src/discord/render/index.ts')
const {
  donniePicture, duoPicture, pictureContainer, profilePicture, ratePicture, recapPicture, recordsPicture, stackPicture,
} = await import('../src/discord/render/pictures.ts')
const { pictureUrl, proudRecord } = await import('../src/discord/render/tokens.ts')
const { editReplyOptions, replyOptions } = await import('../src/discord/poster.ts')
const { nextRungs } = await import('../src/features/alertRules.ts')
const { MOMENT_KEYS } = await import('../src/features/momentRules.ts')
const { roadToGold, soloForm } = await import('../src/features/goldRules.ts')

const PAGE = { base: 'https://recap.example', webToken: 'secret-token' }

const profile = (overrides: Partial<ProfileView> = {}): ProfileView => ({
  gameName: 'Two-Word Name', tagLine: 'NA1', title: 'UNTOUCHABLE', champion: 'Riven', quote: 'one more game',
  rank: 'Gold II · 44 LP',
  collection: MOMENT_KEYS.map((kind) => ({ kind, count: kind === 'UNTOUCHABLE' ? 2 : 0 })),
  quests: nextRungs({ games: 54, mvps: 4, championsWonOn: 11 }),
  opggUrl: 'https://op.gg/x',
  ...overrides,
})

const answer = (body: string, type: string, status = 200) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status, headers: { 'content-type': type } })))

const said = (post: { kind: string; container?: { toJSON(): unknown } }): string =>
  JSON.stringify(post.container?.toJSON() ?? '')

beforeEach(() => {
  env.REPORT_STYLE = 'container'
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('a reply with a picture', () => {
  const reply = (view = profile()) => withPicture(profilePicture(PAGE, 'puuid', view), () => renderProfile(view))

  it('sends it as a file, and never the private address it came from', async () => {
    answer('png', 'image/png')
    const post = await reply()

    expect(fetch).toHaveBeenCalledWith('https://recap.example/s/secret-token/profile/puuid', expect.anything())
    expect(replyOptions(post).files).toEqual([{ name: 'card.png', attachment: Buffer.from('png') }])
    expect(said(post)).toContain('attachment://card.png')
    expect(said(post)).toContain('Two-Word Name’s player card. Untouchable. “one more game”')
    expect(said(post)).not.toContain('secret-token')
  })

  it.each([
    ['the site is down', () => vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('down'))))],
    ['there is nothing to draw', () => answer('Not found', 'text/plain', 404)],
    ['the site answers with a page', () => answer('<html>', 'text/html')],
  ])('is said in words when %s', async (_, arrange) => {
    arrange()
    const post = await reply()

    expect(post).not.toHaveProperty('files')
    expect(said(post)).toContain('1 of 9')
    expect(said(post)).toContain('Untouchable ×2')
    expect(said(post)).toContain('Get 5 MVPs · 4/5')
  })

  it('asks for none when the page is off or embeds are chosen', async () => {
    answer('png', 'image/png')
    await withPicture(profilePicture(null, 'puuid', profile()), () => renderProfile(profile()))
    env.REPORT_STYLE = 'embed'
    expect((await reply()).kind).toBe('embed')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('takes the last picture off when a button brings up the next one', async () => {
    answer('png', 'image/png')
    expect(editReplyOptions(await reply())).toMatchObject({ attachments: [], files: [{ name: 'card.png' }] })
  })

  it('tells someone with no cards how to get one', async () => {
    const empty = profile({
      title: null, quote: null, rank: null, collection: MOMENT_KEYS.map((kind) => ({ kind, count: 0 })),
    })
    expect(said(await renderProfile(empty))).toContain('0 of 9')
  })
})

describe('a picture’s address', () => {
  it('names the command and what it is about', () => {
    expect(pictureUrl(PAGE, 'records')).toBe('https://recap.example/s/secret-token/records')
    expect(pictureUrl(PAGE, 'duo', 'a/b', 'c')).toBe('https://recap.example/s/secret-token/duo/a%2Fb/c')
  })
})

describe('a record in large type', () => {
  it('shows losses only when there are no more of them than wins', () => {
    expect(proudRecord(11, 9)).toBe('11–9')
    expect(proudRecord(2, 2)).toBe('2–2')
    expect(proudRecord(3, 4)).toBe('3 wins')
    expect(proudRecord(1, 5)).toBe('1 win')
    expect(proudRecord(0, 3)).toBeNull()
  })
})

describe('/donnie', () => {
  const game = { champion: 'Yasuo', win: true, kills: 7, deaths: 4, assists: 7, score: 5.6, startedAt: new Date(0) }
  const view: DonnieView = {
    gameName: 'Sample', tagLine: 'NA1', champion: 'Yasuo',
    road: roadToGold([{ tier: 'SILVER', division: 'I', lp: 58, capturedAt: new Date(0) }]),
    form: soloForm([game, game]), games: [{ ...game, championTag: 'Yasuo' }, { ...game, championTag: 'Yasuo' }],
    opggUrl: 'https://op.gg/x',
  }

  it('describes the climb, and says it in words too', async () => {
    expect(donniePicture(PAGE, 'p', view).alt).toContain('Donnie is 42 LP from Gold. Sample, Silver I, 58 LP. 2 wins in 2')
    expect(said(await renderDonnie(view))).toContain('# 42 LP TO GOLD')
  })

  it('has no picture before there is a rank and a game', () => {
    expect(donniePicture(PAGE, 'p', view).url).not.toBeNull()
    expect(donniePicture(PAGE, 'p', { ...view, road: null }).url).toBeNull()
    expect(donniePicture(PAGE, 'p', { ...view, games: [] }).url).toBeNull()
  })
})

describe('/rate', () => {
  const game: LastGame = {
    gameName: 'Sample', champion: 'MonkeyKing', role: 'TOP', win: true, kills: 11, deaths: 0, assists: 7, score: 7.19,
    isMvp: false, queueId: 420, durationS: 1_530, standouts: [{ value: '72%', label: 'of the kills' }],
    card: { kind: 'UNTOUCHABLE', number: 20 }, quest: null,
  }

  it('keeps the build in text under the picture, with the OP.GG button', () => {
    const picture = ratePicture(PAGE, 'p', game, { build: '**Build**', opggUrl: 'https://op.gg/x' })
    const sent = JSON.stringify(pictureContainer('attachment://card.png', picture).toJSON())
    expect(sent).toContain('**Build**')
    expect(sent).toContain('https://op.gg/x')
    expect(picture.alt).toBe('Sample on Wukong: 11/0/7, a win. 7.2 performance score. 72% of the kills. Earned Untouchable, card No. 20')
  })
})

describe('/duo', () => {
  const duo = {
    names: ['a', 'b'] as const, games: 20, wins: 11, losses: 9, avgScore: 5.2, crowned: true,
    best: { queueId: 440, startedAt: new Date(0), avgScore: 7, players: [
      { champion: 'Sona', kda: '2/1/28' }, { champion: 'MonkeyKing', kda: '11/1/9' },
    ] },
    combo: { champions: ['Sona', 'Ekko'] as const, games: 3, wins: 2 },
  }
  const pair = { nameA: 'c', nameB: 'd', games: 4, wins: 2, losses: 2, avgScore: 5 }

  it('lists the other pairs under the best one', () => {
    const picture = duoPicture(PAGE, duo, { others: [pair] })
    expect(picture).toMatchObject({ url: 'https://recap.example/s/secret-token/duo', text: '-# c + d 2–2' })
    expect(picture.alt).toBe('Best duo: a and b. 20 games together. 11–9. Best game together: Sona 2/1/28 and Wukong 11/1/9')
  })

  it('draws the pair asked for, without calling them the best', () => {
    const picture = duoPicture(PAGE, { ...duo, best: null, wins: 8, losses: 12, crowned: false }, { pair: ['p1', 'p2'] })
    expect(picture).toMatchObject({ url: 'https://recap.example/s/secret-token/duo/p1/p2', text: null })
    expect(picture.alt).toBe('a and b. 20 games together. 8 wins')
  })
})

describe('/stack', () => {
  const view: StackView = {
    games: 11, wins: 5, losses: 6, avgScore: 5, minGamesToCrown: 3, page: 1, totalLineups: 2,
    bestFive: {
      names: ['a', 'b', 'c', 'd', 'e'], games: 7, wins: 3, losses: 4, avgScore: 5, crowned: false,
      milestones: { earned: [], next: '7 of 10 games together' },
      featuredGame: { win: true, avgScore: 6, players: [
        { gameName: 'a', champion: 'Fiora', role: 'TOP', kda: '9/2/8' },
      ] },
    },
  }

  it('keeps its buttons, and names no losing record', () => {
    const picture = stackPicture(PAGE, view)
    expect(picture.url).toBe('https://recap.example/s/secret-token/stack/1')
    expect(picture.text).toBe('-# All five-stack games: 11 played, 5 wins. Next milestone: 7 of 10 games together.')
    expect(picture.alt).toBe('Lineup 2 of 2: a, b, c, d, e. 7 games together. 3 wins. a Fiora 9/2/8')
    expect(JSON.stringify(pictureContainer('attachment://card.png', picture).toJSON())).toContain('stack:prev:0')
  })

  it('is drawn once, and again when anything on it changes', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('png', { headers: { 'content-type': 'image/png' } })))
    const words = async () => ({ kind: 'embed' as const, embed: new EmbedBuilder() })
    await withPicture(stackPicture(PAGE, view), words)
    expect(await withPicture(stackPicture(PAGE, view), words)).toMatchObject({ files: [{ name: 'card.png' }] })
    expect(fetch).toHaveBeenCalledTimes(1)

    await withPicture(stackPicture(PAGE, { ...view, games: 12, wins: 6 }), words)
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('has no picture before a five has played', () => {
    expect(stackPicture(PAGE, { ...view, games: 0, bestFive: null }).url).toBeNull()
  })
})

describe('/records', () => {
  it('has no picture until someone holds one', () => {
    expect(recordsPicture(PAGE, { rows: [] }).url).toBeNull()
    expect(recordsPicture(PAGE, {
      rows: [{ label: 'Most kills in a game', gameName: 'a', value: '19 on Kaisa', setAt: new Date(0) }],
    }).alt).toBe('Most kills in a game: 19 on Kaisa, a')
  })
})

describe('the session recap', () => {
  const player = (gameName: string, champions: string[], isCarry = false) => ({
    gameName, champions, isCarry, games: 3, avgScore: 3.5, mvps: 0,
  })
  const view: SessionRecapView = {
    games: 3, wins: 2, startedAt: new Date(0), endedAt: new Date(1), highlight: null,
    players: [player('a', ['Fiora'], true), player('b', ['Briar', 'MonkeyKing', 'Vayne']), player('c', [])],
    gameLinks: [{ number: 1, url: 'https://discord.com/channels/1/2/3' }],
    carryGame: { champion: 'Fiora', kills: 15, deaths: 6, assists: 4 },
    cards: [{ kind: 'THIEF', number: 35, gameName: 'b' }],
  }

  it('names everyone else with what they played, and nobody’s score', () => {
    const picture = recapPicture(PAGE, 'night', view)
    expect(picture.text).toBe(
      '-# Also there: **b** on Briar, Wukong and Vayne · **c**\n' +
      '-# Reports · [Game 1](https://discord.com/channels/1/2/3)',
    )
    expect(picture.text).not.toContain('3.5')
    expect(picture.alt).toBe('3 games, 2 wins. Carry of the Night: a. b earned Thief')
  })

  it('goes back to words without a scored game to put on the card', () => {
    expect(recapPicture(PAGE, 'night', { ...view, carryGame: null }).url).toBeNull()
  })
})
