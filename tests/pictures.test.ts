import { EmbedBuilder } from 'discord.js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProfileView, RoadView, StackView } from '../src/discord/embeds.ts'
import type { LastGame } from '../src/features/lastGame.ts'
import { night, nightPlayer, report } from './factories.ts'

const env = vi.hoisted(() => ({ REPORT_STYLE: 'container' as 'container' | 'embed' }))
vi.mock('../src/env.ts', () => ({ env }))
vi.mock('../src/logger.ts', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

const { renderProfile, renderRoad, withPicture } = await import('../src/discord/render/index.ts')
const {
  awardsPicture, duoPicture, pictureContainer, profilePicture, rankUpPicture, ratePicture, recapPicture, recordsPicture,
  reportPicture, roadPicture, stackPicture,
} = await import('../src/discord/render/pictures.ts')
const { pictureUrl, proudRecord } = await import('../src/discord/render/tokens.ts')
const { editReplyOptions, replyOptions } = await import('../src/discord/poster.ts')
const { sessionNotes } = await import('../src/discord/embeds.ts')
const { nextRungs } = await import('../src/features/alertRules.ts')
const { MOMENT_KEYS } = await import('../src/features/momentRules.ts')
const { DONNIE_QUOTES, roadTo, soloForm } = await import('../src/features/roadRules.ts')

const PAGE = { base: 'https://recap.example', webToken: 'secret-token' }

const profile = (overrides: Partial<ProfileView> = {}): ProfileView => ({
  gameName: 'Two-Word Name', tagLine: 'NA1', title: 'UNTOUCHABLE', champion: 'Riven', skin: 0, frame: null,
  quote: 'one more game',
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
    expect(said(post)).toContain(`1 of ${MOMENT_KEYS.length}`)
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
    expect(said(await renderProfile(empty))).toContain(`0 of ${MOMENT_KEYS.length}`)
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

describe('/road and /donnie', () => {
  const game = { champion: 'Yasuo', win: true, kills: 7, deaths: 4, assists: 7, score: 5.6, startedAt: new Date(0) }
  const view: RoadView = {
    gameName: 'Sample', tagLine: 'NA1', owner: 'Sample', champion: 'Yasuo', skin: 0, title: null, frame: null, quote: null,
    goal: 'GOLD', voice: null, road: roadTo('GOLD', [{ tier: 'SILVER', division: 'I', lp: 58, capturedAt: new Date(0) }]),
    form: soloForm([game, game]), games: [{ ...game, championTag: 'Yasuo' }, { ...game, championTag: 'Yasuo' }],
    opggUrl: 'https://op.gg/x',
  }

  it('describe the climb, and say it in words too', async () => {
    expect(roadPicture(PAGE, 'p', view).alt).toContain('Sample is 42 LP from Gold. Sample, Silver I, 58 LP. 2 wins in 2')
    expect(said(await renderRoad(view))).toContain('# 42 LP TO GOLD')
  })

  it('are two pictures, and only his has his own words on it', async () => {
    const his: RoadView = { ...view, owner: 'Donnie', quote: DONNIE_QUOTES.intro, voice: DONNIE_QUOTES }
    expect(roadPicture(PAGE, 'p', view).url).toBe('https://recap.example/s/secret-token/road/p')
    expect(roadPicture(PAGE, 'p', his).url).toBe('https://recap.example/s/secret-token/donnie/p')
    expect(said(await renderRoad(his))).toContain('DONNIE’S ROAD TO GOLD')
    expect(said(await renderRoad(his))).toContain('flow.')
    expect(said(await renderRoad(view))).not.toContain('flow.')
  })

  it('have no picture before there is a rank and a game', () => {
    expect(roadPicture(PAGE, 'p', { ...view, road: null }).url).toBeNull()
    expect(roadPicture(PAGE, 'p', { ...view, games: [] }).url).toBeNull()
  })
})

describe('/rate', () => {
  const game: LastGame = {
    gameName: 'Sample', champion: 'MonkeyKing', role: 'TOP', win: true, kills: 11, deaths: 0, assists: 7, score: 7.19,
    isMvp: false, queueId: 420, durationS: 1_530, standouts: [{ value: '72%', label: 'of the kills', did: 'was in on 72% of the kills' }],
    card: { kind: 'UNTOUCHABLE', number: 20 }, quest: null, frame: null,
  }

  it('keeps the build in text under the picture, with the OP.GG button', () => {
    const picture = ratePicture(PAGE, 'p', game, { build: '**Build**', opggUrl: 'https://op.gg/x' })
    const sent = JSON.stringify(pictureContainer('attachment://card.png', picture).toJSON())
    expect(sent).toContain('**Build**')
    expect(sent).toContain('https://op.gg/x')
    expect(picture.alt).toBe('Sample on Wukong: 11/0/7, a win. 7.2 performance score. 72% of the kills. Earned Untouchable, card No. 20')
  })

  it('does not mention a low score, even to someone who cannot see the picture', () => {
    const picture = ratePicture(PAGE, 'p', { ...game, score: 3.4, card: null }, { opggUrl: 'https://op.gg/x' })
    expect(picture.alt).toBe('Sample on Wukong: 11/0/7, a win. 72% of the kills')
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

describe('the night’s recap', () => {
  const view = night({
    games: 5, wins: 3, friends: 2, story: 'a and b took 9 kills in a row from 12:04.',
    players: [
      nightPlayer('a', { isCarry: true }),
      nightPlayer('b', { best: { champion: 'MonkeyKing', kills: 3, deaths: 5, assists: 14 }, honor: { label: 'Thief', color: '#22b14c' }, line: '1 objective stolen' }),
    ],
    stacks: [{ names: ['a', 'b'], games: 4, wins: 3, queueIds: [440] }],
    gameLinks: [{ number: 1, url: 'https://discord.com/channels/1/2/3' }],
    cards: [{ kind: 'THIEF', number: 35, gameName: 'b' }],
    goal: { wins: 3, target: 5 },
  })

  it('puts only the small print under the picture, because everyone is on it', () => {
    expect(recapPicture(PAGE, 'night', view).text).toBe(
      '-# Cards · Thief for b\n-# Reports · [Game 1](https://discord.com/channels/1/2/3)',
    )
    // The goal is a bar on the picture, so only the words have to say it.
    expect(sessionNotes(view)).toContain('-# Weekly goal: 3 of 5 wins together')
  })

  it('tells someone who cannot see it about everyone and every stack', () => {
    expect(recapPicture(PAGE, 'night', view).alt).toBe(
      '5 games, 3–2. Carry of the Night: a. a 9/2/8 on Fiora, 34% of the damage. b 3/5/14 on Wukong, Thief, 1 objective stolen. ' +
      'a and b, 4 games together, 3–1. a and b took 9 kills in a row from 12:04',
    )
  })

  it('does not say that nothing was won', () => {
    expect(recapPicture(PAGE, 'night', night({ wins: 0 })).alt).toMatch(/^3 games\. a 9\/2\/8/)
  })

  it('is said in words when every game was typed in, with no champions to draw', () => {
    expect(recapPicture(PAGE, 'night', night({ players: [] })).url).toBeNull()
  })
})

describe('a report, a rank-up and the weekly awards', () => {
  it('fold everyone’s numbers away under a report', () => {
    const picture = reportPicture(PAGE, 'NA1_1', report())
    expect(picture.url).toBe('https://recap.example/s/secret-token/report/NA1_1')
    expect(picture.alt).toBe(
      'DUO, win in Ranked Flex. They took 3 dragons and a Baron. fumu 13/6/16 on Rengar, MVP, 54 vision score. ' +
      'ODD EYE CIRCLE 12/4/13 on Lillia, Clean Farm, 7.1 CS a minute',
    )
    const sent = pictureContainer('attachment://card.png', picture).toJSON()
    expect(sent.components.map((part) => part.type)).toEqual([12, 24])
    expect(JSON.stringify(sent)).toContain('54')
  })

  it('name the rank and the queue it was in', () => {
    const picture = rankUpPicture(PAGE, { puuid: 'p', queue: 'RANKED_FLEX_SR', gameName: 'fumu', from: 'Gold I', to: 'Platinum IV' })
    expect(picture.url).toBe('https://recap.example/s/secret-token/rankup/p/RANKED_FLEX_SR')
    expect(picture.alt).toBe('fumu is Platinum IV, up from Gold I in Ranked Flex')
  })

  it('give the site the moment the awards were worked out, so it draws the same week', () => {
    const picture = awardsPicture(PAGE, 1_796_600_000_000, {
      since: new Date(0), until: new Date(1), goal: null, also: ['c'],
      awards: [{ key: 'MOST_KILLS', subject: 'a', value: '19 kills on Corki', champion: 'Corki' }],
    })
    expect(picture.url).toBe('https://recap.example/s/secret-token/awards/1796600000000')
    expect(picture).toMatchObject({ alt: 'Most Kills in a Game: a, 19 kills on Corki', text: '-# Also on the Rift this week: c' })
  })
})
