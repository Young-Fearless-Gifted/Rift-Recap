import { describe, expect, it, vi } from 'vitest'
import { night, nightPlayer, report, reportMember } from './factories.ts'

// Stops the import chain at champions.ts, which reaches logger -> env (zod-parsed
// at load) and would otherwise fetch a Data Dragon version over the network.
vi.mock('../src/discord/render/champions.ts', () => ({
  dataDragonVersion: () => Promise.resolve('16.24.1'),
  championIconUrlAt: (version: string, champion: string) =>
    `https://ddragon.leagueoflegends.com/cdn/${version}/img/champion/${champion}.png`,
  championKey: (champion: string) => champion,
}))

vi.mock('../src/env.ts', () => ({ env: { REPORT_STYLE: 'container' } }))
vi.mock('../src/logger.ts', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

const {
  MAX_COMPONENTS,
  countComponents,
  squadReportContainer,
  sessionRecapContainer,
  recordsContainer,
  roadContainer,
  duoBoardContainer,
  profileContainer,
  stackContainer,
  weeklyAwardsContainer,
  rateContainer,
} = await import('../src/discord/render/container.ts')
const { addBoardButton } = await import('../src/discord/render/boardLinks.ts')
const { cardEditorContainer } = await import('../src/discord/render/cardEditor.ts')
const { MOMENT_KEYS } = await import('../src/features/momentRules.ts')
const { nextRungs } = await import('../src/features/alertRules.ts')
const { FRAME_KEYS } = await import('../src/features/frameRules.ts')
const { PERSONAL_AWARDS } = await import('../src/features/awardRules.ts')
const { roadTo, soloForm } = await import('../src/features/roadRules.ts')
const { pictureContainer, reportPicture } = await import('../src/discord/render/pictures.ts')
const { parseStackPageButton, stackPagerRow } = await import(
  '../src/discord/render/stackPager.ts'
)
const { editReplyOptions } = await import('../src/discord/poster.ts')

const soloGames = Array.from({ length: 8 }, () => ({
  champion: 'Ahri', win: true, kills: 5, deaths: 3, assists: 7, score: 6.1, startedAt: new Date(),
}))

const fiveStack = report({
  size: 5, heading: 'FIVE-STACK', goal: { wins: 4, target: 5 },
  teamCard: { title: 'Never Surrender', names: ['a', 'b', 'c', 'd', 'e'] },
  members: [0, 1, 2, 3, 4].map((n) => reportMember({
    gameName: `player${n}`, isMvp: n === 0, honor: { label: 'MVP', color: '#fff200' }, line: '8.1 CS a minute',
  })),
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

  it('counts what is folded away', () => {
    const fold = { type: 24, items: [{ label: 'Full stats', components: [{ type: 10 }] }] }
    expect(countComponents({ type: 17, components: [fold] })).toBe(3)
    const picture = pictureContainer('attachment://card.png', reportPicture(null, 'm', fiveStack))
    expect(JSON.stringify(picture.toJSON())).toContain('Full stats')
  })

  it('fits every card that grows with its data', async () => {
    const containers = [
      await squadReportContainer(fiveStack),
      await sessionRecapContainer(night({
        story: 'They took 8 kills in a row from 12:04.',
        players: Array.from({ length: 10 }, (_, n) => nightPlayer(`player${n}`, { isCarry: n === 0 })),
        stacks: Array.from({ length: 6 }, (_, n) => ({ names: ['a', `b${n}`], games: 2, wins: 1, queueIds: [440] })),
        cards: MOMENT_KEYS.map((kind, number) => ({ kind, number, gameName: 'player0' })),
      })),
      recordsContainer({
        rows: Array.from({ length: 10 }, (_, n) => ({
          label: `Record ${n}`, gameName: `player${n}`, value: '123', setAt: new Date(),
        })),
      }),
      cardEditorContainer({
        gameName: 'player0', tagLine: 'na1', title: 'THIEF', champion: 'Ahri', quote: 'one more game', titles: MOMENT_KEYS,
        champions: Array.from({ length: 24 }, (_, n) => `Champion${n}`), frame: 'BLUE', frames: FRAME_KEYS, skin: 2,
        skins: Array.from({ length: 30 }, (_, num) => ({ num, name: `Skin ${num}` })),
      }),
      await roadContainer({
        gameName: 'player0', tagLine: 'na1', owner: 'player0', champion: 'Ahri', skin: 0, title: null, frame: null,
        quote: 'one more game', goal: 'GOLD', voice: null,
        road: roadTo('GOLD', [{ tier: 'SILVER', division: 'I', lp: 58, capturedAt: new Date() }]),
        form: soloForm(soloGames),
        games: soloGames.slice(0, 5).map((game) => ({ ...game, championTag: 'Ahri' })),
        opggUrl: 'https://op.gg/lol/summoners/na/player0-na1',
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
        since: new Date(0), until: new Date(), also: ['player9'], goal: { wins: 3, target: 5 },
        awards: PERSONAL_AWARDS.map((key, n) => ({ key, subject: `player${n}`, value: '8.8 score', champion: 'Ahri' })),
      }),
      profileContainer({
        gameName: 'player0', tagLine: 'na1', title: 'UNTOUCHABLE', champion: 'Ahri', quote: 'one more game',
        skin: 0, frame: null, rank: 'Gold II · 44 LP', collection: MOMENT_KEYS.map((kind) => ({ kind, count: 2 })),
        quests: nextRungs({ games: 54, mvps: 4, championsWonOn: 11 }),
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

  it('leaves room for the web page button on a five-player report', async () => {
    for (const container of [await squadReportContainer(fiveStack)]) {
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
