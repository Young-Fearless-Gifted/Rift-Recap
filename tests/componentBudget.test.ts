import { describe, expect, it, vi } from 'vitest'

// Stops the import chain at champions.ts, which reaches logger -> env (zod-parsed
// at load) and would otherwise fetch a Data Dragon version over the network.
vi.mock('../src/discord/render/champions.ts', () => ({
  dataDragonVersion: () => Promise.resolve('16.24.1'),
  championIconUrlAt: (version: string, champion: string) =>
    `https://ddragon.leagueoflegends.com/cdn/${version}/img/champion/${champion}.png`,
  championKey: (champion: string) => champion,
}))

// The strip composes a PNG with satori and reaches logger -> env. The budget
// is about component counts, so the drawn row is stubbed out; the gallery
// item that references it is counted either way.
vi.mock('../src/discord/render/strip.ts', () => ({
  championStrip: () => Promise.resolve(Buffer.from('')),
  stripName: 'lineup.png',
}))

const {
  MAX_COMPONENTS,
  countComponents,
  squadTableContainer,
  squadReportContainer,
  sessionRecapContainer,
  spotlightContainer,
  recordsContainer,
  duoBoardContainer,
  profileContainer,
  stackContainer,
} = await import('../src/discord/render/container.ts')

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
      sessionRecapContainer({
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
      duoBoardContainer({
        minGamesToCrown: 3,
        crowned: { nameA: 'a', nameB: 'b', games: 12, wins: 9, losses: 3, avgScore: 7.1 },
        pairs: Array.from({ length: 15 }, (_, n) => ({
          nameA: `a${n}`, nameB: `b${n}`, games: 5, wins: 3, losses: 2, avgScore: 6,
        })),
      }),
      await stackContainer({
        games: 9, wins: 5, losses: 4, avgScore: 6.2, minGamesToCrown: 3,
        bestFive: {
          names: ['a', 'b', 'c', 'd', 'e'], games: 7, wins: 4, losses: 3, avgScore: 6.2,
          featuredGame: {
            win: true, avgScore: 7.4,
            queueId: 710, startedAt: new Date(),
            players: [
              { gameName: 'e', champion: 'Fiora', role: 'TOP' },
              { gameName: 'd', champion: 'MonkeyKing', role: 'JUNGLE' },
              { gameName: 'c', champion: 'Ezreal', role: 'MIDDLE' },
              { gameName: 'b', champion: 'Graves', role: 'BOTTOM' },
              { gameName: 'a', champion: 'Rengar', role: 'UTILITY' },
            ],
          },
          crowned: true,
        },
        totals: { kills: 251, deaths: 270, assists: 406, objectives: 108, vision: 1675, hours: 5 },
        bestRun: 3,
        mvps: Array.from({ length: 6 }, (_, n) => ({ gameName: `player${n}`, mvps: 6 - n })),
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
      }),
    ]

    for (const container of containers) {
      expect(countComponents(container.toJSON())).toBeLessThanOrEqual(MAX_COMPONENTS)
    }
  })
})
