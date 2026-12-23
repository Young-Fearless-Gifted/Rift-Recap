/**
 * Render every surface, in both styles, without touching Discord.
 *
 * Runs on sample data by default, so it needs no database and no Riot key —
 * which is the point: the pentakill alert, the rank-up alert and the weekly
 * awards have never fired in a real server, and this is the only way to look
 * at them before they do. It is also where the README screenshots come from.
 *
 * ```
 * npm run preview                 # dump the embed/container JSON
 * npm run preview -- --post       # also post them into the bot test server
 * ```
 *
 * `--post` goes to BOT_TEST_CHANNEL below and nowhere else. Previews are
 * noisy by nature and the other server has people reading it.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { Client, GatewayIntentBits, type ContainerBuilder } from 'discord.js'
import { env } from '../src/env.ts'
import { logger } from '../src/logger.ts'
import { BADGES } from '../src/matches/badges.ts'
import { AWARD_EMOJI, AWARD_LABELS } from '../src/features/awardRules.ts'
import { RECORD_LABELS } from '../src/features/alertRules.ts'
import { roadToGold } from '../src/features/goldRules.ts'
import {
  donnieEmbed,
  momentAlert,
  highlightAlert,
  profileEmbed,
  duoDetailEmbed,
  spotlightEmbed,
  leaderboardEmbed,
  rateEmbed,
  sessionRecap,
  squadReport,
  squadTableEmbed,
  weeklyAwardsEmbed,
  type CardEditorView,
  type DonnieView,
  type MomentView,
  type DuoBoardView,
  type DuoDetailView,
  type HighlightView,
  type SpotlightView,
  type LeaderboardView,
  type ProfileView,
  type RateView,
  type RecordsView,
  type SessionRecapView,
  type SquadReportView,
  type SquadRowView,
  type StackView,
  type WeeklyAwardsView,
} from '../src/discord/embeds.ts'
import {
  donnieContainer,
  duoBoardContainer,
  duoDetailContainer,
  highlightContainer,
  spotlightContainer,
  leaderboardContainer,
  profileContainer,
  rateContainer,
  recordsContainer,
  sessionRecapContainer,
  squadReportContainer,
  squadTableContainer,
  stackContainer,
  weeklyAwardsContainer,
} from '../src/discord/render/container.ts'
import { cardEditorContainer, momentContainer } from '../src/discord/render/cardEditor.ts'
import { addBoardButton, addBoardLine, type BoardTarget } from '../src/discord/render/boardLinks.ts'
import { COLORS, opggProfileUrl } from '../src/discord/render/tokens.ts'
import { describeBuild } from '../src/discord/render/build.ts'
import { championTags } from '../src/discord/render/championEmoji.ts'
import { championIconUrl } from '../src/discord/render/champions.ts'
import { post, setPosterClient } from '../src/discord/poster.ts'

/** The bot test server's channel. Previews never go anywhere else. */
const BOT_TEST_CHANNEL = '1578357068124127354'
const BOT_TEST_GUILD = '1578277111326707824'

const OUT = 'preview'
const shouldPost = process.argv.includes('--post')

/* ------------------------------------------------------------ sample data */

const squadView = async (): Promise<SquadReportView> => ({
  queueId: 710,
  win: true,
  durationS: 1_844,
  isFullSquad: true,
  heading: '⚔️ THE FIVE',
  teamKills: 27,
  teamDeaths: 16,
  teamAssists: 31,
  dragons: 3,
  barons: 2,
  towers: 9,
  heralds: 1,
  thumbnailUrl: await championIconUrl('Aphelios'),
  members: [
    { gameName: 'notkael', tagLine: 'kale', champion: 'Aphelios', role: 'BOTTOM', kills: 3, deaths: 2, assists: 8, score: 7.5, badge: 'MVP', isMvp: true, csPerMinute: 8.1, visionScore: 24, badgeLabel: '👑 MVP' },
    { gameName: 'mimumashin', tagLine: 'NA1', champion: 'Fiora', role: 'TOP', kills: 9, deaths: 4, assists: 4, score: 6.3, badge: 'PLAYMAKER', isMvp: false, csPerMinute: 7.4, visionScore: 15, badgeLabel: '🤝 In the Fight' },
    { gameName: 'bibi', tagLine: 'NA0', champion: 'Ahri', role: 'MIDDLE', kills: 11, deaths: 3, assists: 2, score: 6.0, badge: 'DAMAGE_DEALER', isMvp: false, csPerMinute: 7.9, visionScore: 18, badgeLabel: '🔥 Big Damage' },
    { gameName: 'fumu', tagLine: 'aeri', champion: 'Hecarim', role: 'JUNGLE', kills: 4, deaths: 2, assists: 7, score: 4.4, badge: 'FRONTLINE', isMvp: false, csPerMinute: 5.2, visionScore: 21, badgeLabel: '🛡 Frontline' },
    { gameName: 'Graupel', tagLine: '11037', champion: 'Rell', role: 'UTILITY', kills: 0, deaths: 5, assists: 10, score: 3.8, badge: 'VISION_KING', isMvp: false, csPerMinute: 1.1, visionScore: 52, badgeLabel: `${BADGES.VISION_KING.emoji} ${BADGES.VISION_KING.label}` },
  ],
  mvpLine: '👑 MVP · notkael on Aphelios · 8.1 CS/m',
})

/**
 * The sample recap links its Game 3 to the sample squad report. With `--post`
 * that is the report message just posted; without, the channel itself, so the
 * link in `preview/*.json` still goes somewhere real.
 */
const recapView = (reportMessageId?: string | null): SessionRecapView => ({
  games: 3,
  wins: 2,
  startedAt: new Date('2026-12-05T03:10:00Z'),
  endedAt: new Date('2026-12-05T05:15:00Z'),
  players: [
    { gameName: 'bibi', games: 3, avgScore: 7.0, mvps: 1, isCarry: false, champions: ['Ekko', 'Ahri'] },
    { gameName: 'fumu', games: 3, avgScore: 7.5, mvps: 2, isCarry: true, champions: ['Sona'] },
  ],
  highlight: '**Game 3** · fumu recorded 54 vision score on Sona',
  gameLinks: [{
    number: 3,
    url: `https://discord.com/channels/${BOT_TEST_GUILD}/${BOT_TEST_CHANNEL}${reportMessageId ? `/${reportMessageId}` : ''}`,
  }],
})

const awardsView = (): WeeklyAwardsView => ({
  since: new Date('2026-11-29T02:00:00Z'),
  until: new Date('2026-12-06T02:00:00Z'),
  rows: ([
    { key: 'BEST_SINGLE_GAME', subject: 'bibi', value: '8.8/10 on Ekko · 14 kills', champion: 'Ekko' },
    { key: 'LONGEST_WIN_STREAK', subject: 'bibi', value: '5 wins in a row', champion: 'Ahri' },
    { key: 'MOST_MVPS', subject: 'notkael', value: '4 MVPs', champion: 'Aphelios' },
    { key: 'BIGGEST_LP_CLIMB', subject: 'fumu', value: 'Emerald IV → Emerald III' },
    { key: 'MOST_IMPROVED', subject: 'Graupel', value: '+0.8 avg. performance score' },
    { key: 'DUO_OF_THE_WEEK', subject: 'bibi + notkael', value: '6W 3L' },
  ] as const).map((award) => ({
    emoji: AWARD_EMOJI[award.key], label: AWARD_LABELS[award.key], ...award,
  })),
})

/** Sample post-game alerts. */
const alertViews = (): Record<string, HighlightView> => ({
  pentakill: {
    emoji: '🔥',
    heading: 'PENTAKILL',
    detail: '**bibi** on Ahri · 11 kills that game',
    accent: COLORS.pentakill,
    champion: 'Ahri',
  },
  'quadra-kill': {
    emoji: '🔥',
    heading: 'QUADRA KILL',
    detail: '**notkael** on Aphelios · 12 kills that game',
    accent: COLORS.pentakill,
    champion: 'Aphelios',
  },
  'rank-up': {
    emoji: '🏆',
    heading: 'RANK UP',
    detail: '**fumu** · Gold III → **Gold II** · 34 LP · Ranked Solo/Duo',
    accent: COLORS.rankUp,
  },
  'server-record': {
    emoji: '📜',
    heading: 'NEW SERVER RECORD',
    detail: '**notkael** · Most kills in a game: 17 · previous record: 14',
    accent: COLORS.record,
    champion: 'Aphelios',
  },
  milestone: {
    emoji: '🏅',
    heading: 'MILESTONE',
    detail: '**bibi** · Won on 5 champions\n-# Next: Won on 10 champions',
    accent: COLORS.milestone,
    champion: 'Ekko',
  },
})

/** Second and third most played, as the small icons `/squad` and `/profile` draw. */
const [bibiAlso, fumuAlso, oddAlso, fumuProfileAlso] = await Promise.all([
  championTags(['Graves', 'Corki']),
  championTags(['Rengar', 'Hecarim']),
  championTags(['Vladimir', 'Azir']),
  championTags(['Hecarim', 'Rell']),
])

const squadTableView = (): { rows: readonly SquadRowView[] } => ({
  rows: [
    { gameName: 'bibi', games: 24, wins: 13, losses: 11, mvps: 7, topChampion: 'Ekko', mainRole: 'MIDDLE', soloRank: 'Platinum II', alsoPlayed: bibiAlso },
    { gameName: 'fumu', games: 22, wins: 11, losses: 11, mvps: 4, topChampion: 'Sona', mainRole: 'UTILITY', soloRank: 'Platinum II', alsoPlayed: fumuAlso },
    { gameName: 'ODD EYE CIRCLE', games: 10, wins: 3, losses: 7, mvps: 2, topChampion: 'Ezreal', mainRole: 'MIDDLE', soloRank: 'Gold IV', alsoPlayed: oddAlso },
  ],
})

const profileView = (): ProfileView => ({
  gameName: 'fumu',
  tagLine: 'aeri',
  games: 22,
  wins: 11,
  losses: 11,
  avgScore: 5.5,
  mvps: 4,
  signatureChamp: { champion: 'Sona', games: 6, avgScore: 6.9 },
  signatureMinGames: 5,
  mainRole: 'UTILITY',
  alsoPlays: fumuProfileAlso,
  badges: [
    { label: BADGES.VISION_KING.label, emoji: BADGES.VISION_KING.emoji, count: 7 },
    { label: 'Frontline', emoji: '🛡', count: 2 },
    { label: BADGES.FARM_LORD.label, emoji: BADGES.FARM_LORD.emoji, count: 1 },
    { label: 'In the Fight', emoji: '🤝', count: 1 },
    { label: 'Objective Control', emoji: '🎯', count: 1 },
  ],
  milestones: ['10 ranked games', 'First MVP', 'Won on 5 champions'],
  ranks: [
    { queue: 'Ranked Solo/Duo', rank: 'Platinum II', lp: 69, peak: 'Platinum I' },
    { queue: 'Ranked 5s', rank: 'Gold I', lp: 75 },
    { queue: 'Ranked Flex', rank: 'Gold II', lp: 22 },
  ],
  champions: [
    { champion: 'Sona', games: 6, wins: 4, losses: 2, kills: 9, deaths: 18, assists: 96, avgScore: 6.9 },
    { champion: 'Hecarim', games: 5, wins: 2, losses: 3, kills: 31, deaths: 22, assists: 38, avgScore: 5.1 },
    { champion: 'Rell', games: 4, wins: 2, losses: 2, kills: 3, deaths: 21, assists: 52, avgScore: 5.4 },
    { champion: 'Lulu', games: 4, wins: 2, losses: 2, kills: 4, deaths: 15, assists: 48, avgScore: 5.2 },
    { champion: 'Nami', games: 3, wins: 1, losses: 2, kills: 2, deaths: 11, assists: 33, avgScore: 4.8 },
  ],
  strengths: [{ area: 'vision', value: 7.3 }, { area: 'utility', value: 6.5 }],
  strengthGames: 20,
  opggUrl: opggProfileUrl('fumu', 'aeri'),
})

/** A real Sona build, drawn as icons when `npm run emoji:sync` has run. */
const sampleBuild = await describeBuild({
  keystone: 8214, secondaryTree: 8300, spells: [4, 3],
  items: [3870, 3158, 6617, 3504], trinket: 3364,
})

const rateView = (): RateView => ({
  gameName: 'fumu',
  tagLine: 'aeri',
  champion: 'Sona',
  role: 'UTILITY',
  win: false,
  kills: 0,
  deaths: 4,
  assists: 12,
  score: 6.1,
  scoring: {
    combat: 0.52, vision: 0.74, objectives: 0.56, utility: 0.62,
    phases: { early: 0.48, mid: 0.61 },
    championSampleSize: 28,
  },
  badge: null,
  isMvp: false,
  killParticipation: 0.48,
  damageShare: 0.07,
  csPerMinute: 1.0,
  visionPerMinute: 3.52,
  startedAt: new Date(Date.now() - 2 * 86_400_000),
  queueId: 420,
  build: sampleBuild,
  opggUrl: opggProfileUrl('fumu', 'aeri'),
})

const duoBoardView = (): DuoBoardView => ({
  pairs: [
    { nameA: 'fumu', nameB: 'bibi', games: 7, wins: 4, losses: 3, avgScore: 6.4 },
    { nameA: 'mimumashin', nameB: 'Graupel', games: 4, wins: 2, losses: 2, avgScore: 5.8 },
  ],
  crowned: { nameA: 'bibi', nameB: 'notkael', games: 9, wins: 6, losses: 3, avgScore: 6.9 },
  minGamesToCrown: 3,
})

const duoDetailView = (): DuoDetailView => ({
  nameA: 'fumu',
  nameB: 'ODD EYE CIRCLE',
  games: 7,
  wins: 3,
  losses: 4,
  avgScore: 5.3,
  bestGame: {
    avgScore: 7.2,
    queueId: 440,
    startedAt: new Date('2026-12-06T04:18:00Z'),
    championA: 'Rengar',
    championB: 'Ezreal',
  },
})

// Fictional handles keep this sample distinct from a real match result.
const stackView = (): StackView => ({
  games: 9,
  wins: 4,
  losses: 5,
  avgScore: 6.2,
  page: 0,
  totalLineups: 3,
  bestFive: {
    names: ['notkael', 'Graupel', 'bibi', 'mimumashin', 'fumu'],
    games: 7,
    wins: 4,
    losses: 3,
    avgScore: 6.2,
    hours: 3.9,
    bestRun: 3,
    lastPlayedAt: new Date('2026-12-04T02:11:00Z'),
    milestones: {
      earned: ['5 games together', '3 wins together', '3 wins in a row'],
      next: '7 of 10 games together',
    },
    featuredGame: {
      win: true,
      avgScore: 7.4,
      startedAt: new Date('2026-12-04T02:11:00Z'),
      durationS: 1_938,
      queueId: 440,
      mvpName: 'mimumashin',
      objectives: { kills: 29, dragons: 3, barons: 1, heralds: 1, towers: 8 },
      players: [
        { gameName: 'mimumashin', champion: 'Fiora', role: 'TOP', isMvp: true },
        { gameName: 'fumu', champion: 'MonkeyKing', role: 'JUNGLE' },
        { gameName: 'bibi', champion: 'Ezreal', role: 'MIDDLE' },
        { gameName: 'notkael', champion: 'Graves', role: 'BOTTOM' },
        { gameName: 'Graupel', champion: 'Rengar', role: 'UTILITY' },
      ],
    },
    crowned: false,
    isMostPlayed: true,
  },
  minGamesToCrown: 3,
  totals: { kills: 251, deaths: 270, assists: 406, objectives: 108, vision: 1675, hours: 5.0 },
  bestRun: 3,
})

/** The Game of the Week's build: an Ekko mid. */
const spotlightBuild = await describeBuild({
  keystone: 8112, secondaryTree: 8000, spells: [4, 14],
  items: [3152, 3020, 4645, 3089], trinket: 3340,
})

const spotlightView = (): SpotlightView => ({
  gameName: 'bibi',
  champion: 'Ekko',
  queueId: 440,
  startedAt: new Date('2026-12-07T04:20:00Z'),
  role: 'MIDDLE',
  score: 8.8,
  kills: 14,
  assists: 8,
  visionScore: 25,
  objectiveTakedowns: 4,
  build: spotlightBuild,
})

const leaderboardView = (): LeaderboardView => ({
  rows: [
    { stat: 'mvps', gameName: 'bibi', value: 3, champion: 'Ekko' },
    { stat: 'damageShare', gameName: 'bibi', value: 0.36, match: {
      champion: 'Ekko', queueId: 440, startedAt: new Date('2026-12-07T04:20:00Z'),
    } },
    { stat: 'visionScore', gameName: 'fumu', value: 54, match: {
      champion: 'Sona', queueId: 440, startedAt: new Date('2026-12-07T04:20:00Z'),
    } },
    { stat: 'csPerMinute', gameName: 'notkael', value: 9.6, match: {
      champion: 'Aphelios', queueId: 710, startedAt: new Date('2026-12-07T06:10:00Z'),
    } },
    { stat: 'assists', gameName: 'Graupel', value: 21, match: {
      champion: 'Rell', queueId: 710, startedAt: new Date('2026-12-07T06:10:00Z'),
    } },
  ],
})

const momentView = (): MomentView => ({
  gameName: 'Sample Bot', champion: 'Vayne', kind: 'UNTOUCHABLE', line: 'Won without dying', number: 29, times: 2,
  kills: 11, deaths: 0, assists: 7, queueId: 420, pictureUrl: 'https://rift-recap.example/card/sample',
})
const cardEditorView = (): CardEditorView => ({
  gameName: 'Sample Bot', tagLine: 'DEMO', title: 'MENACE', champion: 'Yasuo', quote: 'mid gap',
  titles: ['UNTOUCHABLE', 'MENACE'], champions: ['Yasuo', 'Ashe', 'Malzahar'],
})

const donnieChampions = ['Ashe', 'Ashe', 'Yasuo', 'Malzahar', 'Yasuo'] as const
const donnieTags = await championTags(donnieChampions)
const donnieView = (): DonnieView => ({
  gameName: 'Sample Donnie',
  tagLine: 'DEMO',
  road: roadToGold([
    { tier: 'SILVER', division: 'II', lp: 81, capturedAt: new Date(Date.now() - 9 * 86_400_000) },
    { tier: 'SILVER', division: 'I', lp: 58, capturedAt: new Date(Date.now() - 3_600_000) },
  ]),
  winStreak: 3,
  games: donnieChampions.map((champion, n) => ({
    champion, championTag: donnieTags[n] ?? champion, win: n !== 3,
    kills: 9 - n, deaths: 2 + n, assists: 7 + n, score: 7.1 - n / 2,
    startedAt: new Date(Date.now() - (n + 1) * 2 * 3_600_000),
  })),
})

const recordsView = (): RecordsView => ({
  rows: [
    { label: RECORD_LABELS.HIGHEST_SCORE, gameName: 'fumu', value: '8.4 on Sona', setAt: new Date(Date.now() - 5 * 86_400_000) },
    { label: RECORD_LABELS.MOST_KILLS, gameName: 'bibi', value: '19 kills on Corki', setAt: new Date(Date.now() - 2 * 86_400_000) },
    { label: RECORD_LABELS.LONGEST_WIN_STREAK, gameName: 'notkael', value: '3 wins', setAt: new Date(Date.now() - 86_400_000) },
    { label: RECORD_LABELS.MOST_MVPS, gameName: 'bibi', value: '8 MVPs', setAt: new Date(Date.now() - 86_400_000) },
  ],
})

/* ----------------------------------------------------------------- render */

await mkdir(OUT, { recursive: true })

const squad = await squadView()
const written: string[] = []

const json = async (name: string, value: unknown): Promise<void> => {
  const path = `${OUT}/${name}.json`
  await writeFile(path, JSON.stringify(value, null, 2))
  written.push(path)
}

/** Cards as they look in a server whose web page is on. */
const PAGE = { base: 'https://rift-recap.example', webToken: 'sample' }
const linked = (container: ContainerBuilder, to: BoardTarget): unknown => {
  addBoardLine({ kind: 'container', container }, PAGE, to)
  return container.toJSON()
}
const withButton = (container: ContainerBuilder, to: BoardTarget): unknown => {
  addBoardButton({ kind: 'container', container }, PAGE, to)
  return container.toJSON()
}

// Style one: embeds.
await json('squad-report.embed', squadReport(squad).toJSON())
await json('session-recap.embed', sessionRecap(recapView()).toJSON())
const spotlight = spotlightView()
const spotlightPortrait = spotlight ? await championIconUrl(spotlight.champion) : undefined
await json('weekly-awards.embed', weeklyAwardsEmbed(awardsView(), spotlightPortrait).toJSON())
for (const [name, view] of Object.entries(alertViews())) {
  await json(`${name}.embed`, highlightAlert(view).toJSON())
}

// Style two: Components V2.
await json('squad-report.container', withButton(await squadReportContainer(squad), 'games'))
await json('session-recap.container', withButton(await sessionRecapContainer(recapView()), 'games'))
await json('squad-table.container', linked(await squadTableContainer(squadTableView()), 'cards'))
await json('profile.container', linked(await profileContainer(profileView()), profileView()))
for (const [name, view] of Object.entries(alertViews())) {
  const card = await highlightContainer(view)
  await json(`${name}.container`, view.accent === COLORS.record ? withButton(card, 'records') : card.toJSON())
}
await json('rate.container', linked(await rateContainer(rateView()), rateView()))
await json('duo-board.container', linked(duoBoardContainer(duoBoardView()), 'duos'))
await json('duo-detail.container', linked(await duoDetailContainer(duoDetailView()), 'duos'))
const stackCard = await stackContainer(stackView())
await json('stack.container', linked(await stackContainer(stackView()), 'games'))
const awardsCard = await weeklyAwardsContainer(awardsView())
await json('weekly-awards.container', withButton(await weeklyAwardsContainer(awardsView()), 'week'))
const leaderboard = await leaderboardContainer(leaderboardView())
await json('leaderboard.container', linked(await leaderboardContainer(leaderboardView()), 'week'))
await json('spotlight.container', linked(spotlightContainer(spotlight, spotlightPortrait), 'week'))
await json('records.container', linked(recordsContainer(recordsView()), 'records'))
await json('moment.container', withButton(momentContainer(momentView(), 'https://rift-recap.example/card/sample'), 'binder'))
await json('moment.embed', highlightAlert(momentAlert(momentView())).toJSON())
await json('card.container', linked(cardEditorContainer(cardEditorView()), cardEditorView()))
await json('donnie.container', linked(await donnieContainer(donnieView()), donnieView()))
await json('donnie.embed', donnieEmbed(donnieView()).toJSON())
await json('squad-table.embed', squadTableEmbed(squadTableView()).toJSON())
await json('profile.embed', profileEmbed(profileView()).toJSON())
await json('duo-detail.embed', duoDetailEmbed(duoDetailView()).toJSON())
await json('leaderboard.embed', leaderboardEmbed(leaderboardView()).toJSON())
await json('spotlight.embed', spotlightEmbed(spotlight, spotlightPortrait).toJSON())
await json('rate.embed', rateEmbed(rateView()).toJSON())

for (const line of written) logger.info({ file: line }, 'wrote')
logger.info({ style: env.REPORT_STYLE }, 'preview rendered')

/* ------------------------------------------------------------------- post */

if (shouldPost) {
  const client = new Client({ intents: [GatewayIntentBits.Guilds] })
  await client.login(env.DISCORD_TOKEN)
  setPosterClient(client)

  await post(BOT_TEST_CHANNEL, { kind: 'embed', embed: squadReport(squad) })
  const reportId = await post(BOT_TEST_CHANNEL, { kind: 'container', container: await squadReportContainer(squad) })
  await post(BOT_TEST_CHANNEL, {
    kind: 'container',
    container: await sessionRecapContainer(recapView(reportId)),
  })
  await post(BOT_TEST_CHANNEL, { kind: 'container', container: awardsCard })
  await post(BOT_TEST_CHANNEL, {
    kind: 'container',
    container: await squadTableContainer(squadTableView()),
  })
  await post(BOT_TEST_CHANNEL, { kind: 'container', container: await profileContainer(profileView()) })
  await post(BOT_TEST_CHANNEL, { kind: 'container', container: await rateContainer(rateView()) })
  await post(BOT_TEST_CHANNEL, { kind: 'container', container: duoBoardContainer(duoBoardView()) })
  await post(BOT_TEST_CHANNEL, {
    kind: 'container',
    container: await duoDetailContainer(duoDetailView()),
  })
  await post(BOT_TEST_CHANNEL, { kind: 'container', container: stackCard })
  await post(BOT_TEST_CHANNEL, { kind: 'container', container: leaderboard })
  await post(BOT_TEST_CHANNEL, { kind: 'container', container: spotlightContainer(spotlight, spotlightPortrait) })
  await post(BOT_TEST_CHANNEL, { kind: 'container', container: recordsContainer(recordsView()) })
  for (const view of Object.values(alertViews())) {
    await post(BOT_TEST_CHANNEL, { kind: 'container', container: await highlightContainer(view) })
  }

  logger.info({ channelId: BOT_TEST_CHANNEL }, 'preview posted')
  await client.destroy()
}
