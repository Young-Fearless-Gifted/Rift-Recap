import { describe, expect, it, vi } from 'vitest'

// Stops the import chain at champions.ts, which reaches logger -> env (zod-parsed
// at load) and would otherwise fetch a Data Dragon version over the network.
vi.mock('../src/discord/render/champions.ts', () => ({
  dataDragonVersion: () => Promise.resolve('16.24.1'),
  championIconUrlAt: (version: string, champion: string) =>
    `https://ddragon.leagueoflegends.com/cdn/${version}/img/champion/${champion}.png`,
  championKey: (champion: string) => champion,
}))

vi.mock('../src/logger.ts', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

const {
  MAX_COMPONENTS,
  countComponents,
  squadTableContainer,
  squadReportContainer,
  sessionRecapContainer,
  spotlightContainer,
  recordsContainer,
  donnieContainer,
  duoBoardContainer,
  profileContainer,
  stackContainer,
  weeklyAwardsContainer,
  rateContainer,
} = await import('../src/discord/render/container.ts')
const { addBoardButton } = await import('../src/discord/render/boardLinks.ts')
const { cardEditorContainer } = await import('../src/discord/render/cardEditor.ts')
const { MOMENT_KEYS } = await import('../src/features/momentRules.ts')
const { parseStackPageButton, stackPagerRow } = await import(
  '../src/discord/render/stackPager.ts'
)
const { editReplyOptions } = await import('../src/discord/poster.ts')

const squadRow = (n: number) => ({
  gameName: `player${n}`,
  games: 40 + n,
  wins: 20,
  losses: 20 + n,
  avgScore: 5.5,
  mvps: 3,
  topChampion: 'Ahri',
})

const member = (n: number) => ({
  gameName: `player${n}`,
  tagLine: 'na1',
  champion: 'Ahri',
  role: 'MIDDLE',
  kills: 10,
  deaths: 4,
  assists: 12,
  score: 7.2,
  badge: null,
  isMvp: n === 0,
  csPerMinute: 7.4,
  visionScore: 31,
})

describe('the 40-component budget', () => {
  // Discord counts every nested component. The arithmetic is easy to get
  // wrong by hand, and getting it wrong does not degrade the card — the whole
  // command answers "Invalid Form Body" instead.
  it('counts a container, its children and a section thumbnail', () => {
    expect(countComponents({ type: 17, components: [{ type: 10 }, { type: 14 }] })).toBe(3)
    expect(
      countComponents({ type: 17, components: [{ type: 9, components: [{ type: 10 }], accessory: { type: 11 } }] }),
    ).toBe(4)
  })

  it('fits /squad for the roster that broke it, with portraits intact', async () => {
    const six = await squadTableContainer({ rows: [0, 1, 2, 3, 4, 5].map(squadRow) })
    const json = six.toJSON()

    expect(countComponents(json)).toBeLessThanOrEqual(MAX_COMPONENTS)
    expect(JSON.stringify(json)).toContain('Ahri.png')
  })

  it('keeps every player when a roster is too big for portraits', async () => {
    const rows = Array.from({ length: 40 }, (_, n) => squadRow(n))
    const huge = await squadTableContainer({ rows })
    const json = huge.toJSON()

    expect(countComponents(json)).toBeLessThanOrEqual(MAX_COMPONENTS)
    // Dropping members to fit would be a worse card than dropping pictures.
    for (const row of rows) expect(JSON.stringify(json)).toContain(row.gameName)
  })

  it('fits every card that grows with its data', async () => {
    const containers = [
      await squadTableContainer({ rows: [0, 1, 2, 3, 4, 5, 6, 7].map(squadRow) }),
      await squadReportContainer({
        queueId: 440, win: true, durationS: 2_100, isFullSquad: true,
        teamKills: 44, teamDeaths: 21, teamAssists: 70,
        dragons: 4, barons: 2, towers: 11, heralds: 2,
        mvpLine: 'MVP · player0 went 6/2/10 on Ahri',
        members: [0, 1, 2, 3, 4].map(member),
      }),
      await sessionRecapContainer({
        games: 9, wins: 5, startedAt: new Date(), endedAt: new Date(),
        highlight: 'Game 2 · player0 had 14 assists on Ahri',
        players: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({
          gameName: `player${n}`, games: 9,
          avgScore: 6.1, mvps: 2, isCarry: n === 0,
        })),
      }),
      spotlightContainer({
        gameName: 'player0', champion: 'Ahri', queueId: 440, startedAt: new Date(),
        role: 'MIDDLE', score: 9.2, kills: 14, assists: 8, visionScore: 25, objectiveTakedowns: 4,
      }, 'https://ddragon.leagueoflegends.com/cdn/16.24.1/img/champion/Ahri.png'),
      recordsContainer({
        rows: Array.from({ length: 10 }, (_, n) => ({
          label: `Record ${n}`, gameName: `player${n}`, value: '123', setAt: new Date(),
        })),
      }),
      cardEditorContainer({
        gameName: 'player0', tagLine: 'na1', title: 'THIEF', champion: 'Ahri', quote: 'flow.', titles: MOMENT_KEYS,
        champions: Array.from({ length: 24 }, (_, n) => `Champion${n}`),
      }),
      await donnieContainer({
        gameName: 'player0', tagLine: 'na1',
        road: { rank: 'Silver I', lp: 58, toGo: 42, progress: 0.9, climbed: { lp: 77, since: new Date() } },
        winStreak: 7,
        games: Array.from({ length: 5 }, (_, n) => ({
          champion: 'Ahri', championTag: 'Ahri', win: n % 2 === 0, kills: 5, deaths: 3, assists: 7,
          score: 6.1, startedAt: new Date(),
        })),
      }),
      duoBoardContainer({
        minGamesToCrown: 3,
        crowned: { nameA: 'a', nameB: 'b', games: 12, wins: 9, losses: 3, avgScore: 7.1 },
        pairs: Array.from({ length: 15 }, (_, n) => ({
          nameA: `a${n}`, nameB: `b${n}`, games: 5, wins: 3, losses: 2, avgScore: 6,
        })),
      }),
      await stackContainer({
        games: 9, wins: 4, losses: 5, avgScore: 6.2, minGamesToCrown: 3,
        page: 0, totalLineups: 3,
        bestFive: {
          names: ['a', 'b', 'c', 'd', 'e'], games: 7, wins: 4, losses: 3, avgScore: 6.2,
          hours: 3.9, bestRun: 2,
          milestones: { earned: ['5 games together', '3 wins together'], next: '7 of 10 games together' },
          featuredGame: {
            win: true, avgScore: 7.4,
            queueId: 440, startedAt: new Date(),
            objectives: { dragons: 3, barons: 1, heralds: 0, towers: 8 },
            players: [
              { gameName: 'e', champion: 'Fiora', role: 'TOP' },
              { gameName: 'd', champion: 'MonkeyKing', role: 'JUNGLE' },
              { gameName: 'c', champion: 'Ezreal', role: 'MIDDLE' },
              { gameName: 'b', champion: 'Graves', role: 'BOTTOM' },
              { gameName: 'a', champion: 'Rengar', role: 'UTILITY' },
            ],
          },
          crowned: false,
          isMostPlayed: true,
        },
        totals: { kills: 251, deaths: 270, assists: 406, objectives: 108, vision: 1675, hours: 5 },
        bestRun: 3,
      }),
      await weeklyAwardsContainer({
        rows: Array.from({ length: 6 }, (_, n) => ({
          emoji: '🏅', label: `Award ${n}`, subject: `player${n}`, value: '8.8/10', champion: 'Ahri',
        })),
      }),
      await profileContainer({
        gameName: 'player0', tagLine: 'na1', games: 120, wins: 60, losses: 60,
        avgScore: 6.2, mvps: 14, signatureMinGames: 5,
        signatureChamp: { champion: 'Ahri', games: 30, avgScore: 7.1 },
        ranks: [
          { queue: 'Ranked Solo/Duo', rank: 'Gold II', lp: 44 },
          { queue: 'Ranked Flex', rank: 'Silver I', lp: 12 },
          { queue: 'Ranked 5s', rank: 'Bronze III', lp: 80 },
        ],
        badges: Array.from({ length: 8 }, (_, n) => ({ emoji: '🎯', label: `Badge ${n}`, count: n })),
        milestones: ['100 ranked games', '10 MVPs', 'Won on 20 champions'],
        champions: ['Ahri', 'Sona', 'Lux', 'Ekko', 'Rell'].map((champion) => ({
          champion, games: 10, wins: 5, losses: 5, kills: 40, deaths: 30, assists: 60, avgScore: 6,
        })),
        strengths: [{ area: 'vision', value: 7.1 }, { area: 'utility', value: 6.4 }],
        strengthGames: 20,
        opggUrl: 'https://op.gg/lol/summoners/na/player0-na1',
      }),
      await rateContainer({
        gameName: 'player0', tagLine: 'na1', champion: 'Sona', role: 'UTILITY', win: true,
        kills: 2, deaths: 1, assists: 20, score: 7.4, badge: 'MVP', isMvp: true,
        killParticipation: 0.6, damageShare: 0.1, csPerMinute: 1, visionPerMinute: 3,
        startedAt: new Date(), queueId: 420,
        scoring: { combat: 0.5, vision: 0.8, objectives: 0.5, utility: 0.7, phases: { early: 0.5, mid: 0.6 }, championSampleSize: 30 },
        build: '**Build**\n**Aery** · Resolve · Flash + Ignite\nMoonstone · Ardent Censer',
        opggUrl: 'https://op.gg/lol/summoners/na/player0-na1',
      }),
    ]

    for (const container of containers) {
      expect(countComponents(container.toJSON())).toBeLessThanOrEqual(MAX_COMPONENTS)
    }
  })

  it('leaves room for the web page button on a five-player report and a big roster', async () => {
    const cards = [
      await squadReportContainer({
        queueId: 440, win: true, durationS: 2_100, isFullSquad: true,
        teamKills: 44, teamDeaths: 21, teamAssists: 70,
        dragons: 4, barons: 2, towers: 11, heralds: 2,
        mvpLine: 'MVP · player0 went 6/2/10 on Ahri',
        members: [0, 1, 2, 3, 4].map(member),
      }),
      ...(await Promise.all([10, 11, 12, 13].map((size) =>
        squadTableContainer({ rows: Array.from({ length: size }, (_, n) => squadRow(n)) }),
      ))),
    ]
    for (const container of cards) {
      addBoardButton({ kind: 'container', container }, { base: 'https://recap.example', webToken: 't' }, 'games')
      const json = container.toJSON()
      expect(JSON.stringify(json)).toContain('https://recap.example/s/t#games')
      expect(countComponents(json)).toBeLessThanOrEqual(MAX_COMPONENTS)
    }
  })

  it('adds lineup pager buttons only when multiple stack variants exist', async () => {
    const base = {
      games: 9, wins: 4, losses: 5, avgScore: 6.2, minGamesToCrown: 3,
      bestFive: {
        names: ['a', 'b', 'c', 'd', 'e'], games: 7, wins: 4, losses: 3, avgScore: 6.2,
        hours: 3.9, bestRun: 2,
        milestones: { earned: ['5 games together', '3 wins together'], next: '7 of 10 games together' },
        featuredGame: {
          win: true, avgScore: 7.4, queueId: 440, startedAt: new Date(),
          objectives: { dragons: 3, barons: 1, heralds: 0, towers: 8 },
          players: [
            { gameName: 'e', champion: 'Fiora', role: 'TOP' },
            { gameName: 'd', champion: 'MonkeyKing', role: 'JUNGLE' },
            { gameName: 'c', champion: 'Ezreal', role: 'MIDDLE' },
            { gameName: 'b', champion: 'Graves', role: 'BOTTOM' },
            { gameName: 'a', champion: 'Rengar', role: 'UTILITY' },
          ],
        },
        crowned: false,
      },
      totals: { kills: 251, deaths: 270, assists: 406, objectives: 108, vision: 1675, hours: 5 },
    }

    const single = (await stackContainer({ ...base, page: 0, totalLineups: 1 })).toJSON()
    expect(JSON.stringify(single)).not.toContain('stack:next:')

    const second = (await stackContainer({ ...base, page: 1, totalLineups: 3 })).toJSON()
    const raw = JSON.stringify(second)
    expect(raw).toContain('Lineup 2 of 3')
    expect(raw).toContain('stack:prev:0')
    expect(raw).toContain('2 / 3')
    expect(raw).toContain('stack:next:2')
    expect(countComponents(second)).toBeLessThanOrEqual(MAX_COMPONENTS)
  })
})

describe('stack variant pager', () => {
  it('parses only prev and next stack button ids', () => {
    expect(parseStackPageButton('stack:next:1')).toBe(1)
    expect(parseStackPageButton('stack:prev:0')).toBe(0)
    expect(parseStackPageButton('stack:page:1')).toBeNull()
    expect(parseStackPageButton('other:next:1')).toBeNull()
  })

  it('disables Previous on the first page and Next on the last with unique ids', () => {
    expect(stackPagerRow(0, 1)).toBeNull()

    const first = stackPagerRow(0, 2)!.toJSON()
    const firstIds = first.components.map((button) => ('custom_id' in button ? button.custom_id : ''))
    expect(new Set(firstIds).size).toBe(3)
    expect(first.components[0]?.disabled).toBe(true)
    expect(first.components[1]?.disabled).toBe(true)
    expect(first.components[2]?.disabled).toBe(false)

    const last = stackPagerRow(1, 2)!.toJSON()
    expect(last.components[0]?.disabled).toBe(false)
    expect(last.components[2]?.disabled).toBe(true)
  })

  it('clears an old lineup picture when paging a reply', async () => {
    const container = await stackContainer({
      games: 1, wins: 1, losses: 0, avgScore: 7, minGamesToCrown: 3, bestFive: null,
    })
    const edited = editReplyOptions({ kind: 'container', container })
    expect(edited.attachments).toEqual([])
  })
})
