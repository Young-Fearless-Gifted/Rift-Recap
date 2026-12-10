/**
 * Render every surface, in all three styles, without touching Discord.
 *
 * Runs on sample data by default, so it needs no database and no Riot key —
 * which is the point: the pentakill alert, the rank-up alert and the weekly
 * awards have never fired in a real server, and this is the only way to look
 * at them before they do. It is also where the README screenshots come from.
 *
 * ```
 * npm run preview                 # write PNGs and dump the embed/container JSON
 * npm run preview -- --post       # also post them into the bot test server
 * ```
 *
 * `--post` goes to BOT_TEST_CHANNEL below and nowhere else. Previews are
 * noisy by nature and the other server has people reading it.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { Client, GatewayIntentBits } from 'discord.js'
import { env } from '../src/env.ts'
import { logger } from '../src/logger.ts'
import {
  highlightAlert,
  profileEmbed,
  duoDetailEmbed,
  leaderboardEmbed,
  rateEmbed,
  sessionRecap,
  squadReport,
  squadTableEmbed,
  weeklyAwardsEmbed,
  type DuoBoardView,
  type DuoDetailView,
  type HighlightView,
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
  duoBoardContainer,
  duoDetailContainer,
  highlightContainer,
  leaderboardContainer,
  profileContainer,
  rateContainer,
  recordsContainer,
  sessionRecapContainer,
  squadReportContainer,
  squadTableContainer,
  stackContainer,
} from '../src/discord/render/container.ts'
import { COLORS } from '../src/discord/render/tokens.ts'
import { squadReportImage, weeklyAwardsImage } from '../src/discord/render/image.ts'
import { championIconUrl } from '../src/discord/render/champions.ts'
import { post, setPosterClient } from '../src/discord/poster.ts'

/** The bot test server's channel. Previews never go anywhere else. */
const BOT_TEST_CHANNEL = '1578357068124127354'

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
    { gameName: 'mimumashin', tagLine: 'NA1', champion: 'Fiora', role: 'TOP', kills: 9, deaths: 4, assists: 4, score: 6.3, badge: 'PLAYMAKER', isMvp: false, csPerMinute: 7.4, visionScore: 15, badgeLabel: '🤝 Playmaker' },
    { gameName: 'bibi', tagLine: 'NA0', champion: 'Ahri', role: 'MIDDLE', kills: 11, deaths: 3, assists: 2, score: 6.0, badge: 'DAMAGE_DEALER', isMvp: false, csPerMinute: 7.9, visionScore: 18, badgeLabel: '🔥 Damage Dealer' },
    { gameName: 'fumu', tagLine: 'aeri', champion: 'Hecarim', role: 'JUNGLE', kills: 4, deaths: 2, assists: 7, score: 4.4, badge: 'FRONTLINE', isMvp: false, csPerMinute: 5.2, visionScore: 21, badgeLabel: '🛡 Frontline' },
    { gameName: 'Graupel', tagLine: '11037', champion: 'Rell', role: 'UTILITY', kills: 0, deaths: 5, assists: 10, score: 3.8, badge: 'VISION_KING', isMvp: false, csPerMinute: 1.1, visionScore: 52, badgeLabel: '👁 Vision King' },
  ],
  mvpLine: 'MVP goes to notkael, and it was not close. 3/2/8 on Aphelios.',
  casterLine: 'All five, all together, all over it.',
})

const recapView = (): SessionRecapView => ({
  games: 3,
  wins: 2,
  startedAt: new Date('2026-12-05T03:10:00Z'),
  endedAt: new Date('2026-12-05T05:15:00Z'),
  players: [
    { gameName: 'bibi', games: 3, avgScore: 7.0, mvps: 1, isCarry: false },
    { gameName: 'fumu', games: 3, avgScore: 7.5, mvps: 2, isCarry: true },
  ],
  highlight: '**Game 3** · fumu recorded 54 vision score on Sona',
})

const awardsView = (): WeeklyAwardsView => ({
  casterLine: 'What a week. Here is who made it one.',
  rows: [
    { emoji: '🔥', label: 'Hot Streak', subject: 'bibi', value: '5 wins in a row' },
    { emoji: '👑', label: 'Most MVPs', subject: 'notkael', value: '4 MVPs' },
    { emoji: '📈', label: 'Biggest Climb', subject: 'fumu', value: 'Gold IV → Gold II' },
    { emoji: '👁', label: 'Vision King', subject: 'Graupel', value: '1.84 vision / min' },
    { emoji: '🎯', label: 'Best Game', subject: 'bibi', value: '9.2 on Ahri' },
  ],
})

/** The four alerts. None of them has ever fired in a real server. */
const alertViews = (): Record<string, HighlightView> => ({
  pentakill: {
    emoji: '🔥',
    heading: 'PENTAKILL',
    casterLine: 'bibi just took all five. Ahri, and nobody left standing.',
    detail: 'Ahri · 5 kills',
    accent: COLORS.pentakill,
    champion: 'Ahri',
  },
  'rank-up': {
    emoji: '🏆',
    heading: 'RANK UP',
    casterLine: 'fumu is Gold II. Up and not looking back.',
    detail: 'Ranked Solo/Duo · Gold II · 34 LP',
    accent: COLORS.rankUp,
  },
  'server-record': {
    emoji: '📜',
    heading: 'NEW SERVER RECORD',
    casterLine: 'Write it down: notkael, 17, most kills in a game.',
    detail: 'Most kills in a game: 17 · previous 14',
    accent: COLORS.record,
  },
  milestone: {
    emoji: '🏅',
    heading: 'MILESTONE',
    casterLine: 'Put it on the board — bibi hits a 5-champion pool.',
    detail: 'Won on 5 champions',
    accent: COLORS.milestone,
  },
})

const squadTableView = (): { rows: readonly SquadRowView[] } => ({
  rows: [
    { gameName: 'bibi', games: 24, wins: 13, losses: 11, mvps: 7, topChampion: 'Ekko' },
    { gameName: 'fumu', games: 22, wins: 11, losses: 11, mvps: 4, topChampion: 'Sona' },
    { gameName: 'ODD EYE CIRCLE', games: 10, wins: 3, losses: 7, mvps: 2, topChampion: 'Ezreal' },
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
  badges: [
    { label: 'Vision King', emoji: '👁', count: 7 },
    { label: 'Frontline', emoji: '🛡', count: 2 },
    { label: 'Farm Lord', emoji: '💰', count: 1 },
    { label: 'Playmaker', emoji: '🤝', count: 1 },
    { label: 'Objective Hunter', emoji: '🎯', count: 1 },
  ],
  milestones: ['10 tracked games', 'First MVP', 'Won on 5 champions'],
  ranks: [
    { queue: 'Ranked Solo/Duo', rank: 'Platinum II', lp: 69 },
    { queue: 'Ranked 5s', rank: 'Gold I', lp: 75 },
    { queue: 'Ranked Flex', rank: 'Gold II', lp: 22 },
  ],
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
  badge: null,
  isMvp: false,
  killParticipation: 0.48,
  damageShare: 0.07,
  csPerMinute: 1.0,
  visionPerMinute: 3.52,
  startedAt: new Date(Date.now() - 2 * 86_400_000),
  queueId: 420,
})

const duoBoardView = (): DuoBoardView => ({
  pairs: [
    { nameA: 'bibi', nameB: 'notkael', games: 9, wins: 6, losses: 3, avgScore: 6.9 },
    { nameA: 'fumu', nameB: 'bibi', games: 7, wins: 4, losses: 3, avgScore: 6.4 },
    { nameA: 'mimumashin', nameB: 'Graupel', games: 4, wins: 2, losses: 2, avgScore: 5.8 },
  ],
  crowned: { nameA: 'bibi', nameB: 'notkael', games: 9, wins: 6, losses: 3, avgScore: 6.9 },
  minGamesToCrown: 3,
  casterLine: 'bibi and notkael are 6W 3L together and it is not an accident.',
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

const stackView = (): StackView => ({
  games: 9,
  wins: 5,
  losses: 4,
  avgScore: 6.2,
  bestFive: {
    names: ['bibi', 'fumu', 'notkael', 'mimumashin', 'Graupel'],
    games: 7,
    wins: 4,
    losses: 3,
    avgScore: 6.2,
    champions: ['Graves', 'Rengar', 'Aphelios', 'Fiora', 'MonkeyKing'],
    crowned: true,
  },
  minGamesToCrown: 3,
  casterLine: 'Nobody has an answer for this five. 4W 3L together.',
  totals: { kills: 251, deaths: 270, assists: 406, objectives: 108, vision: 1675, hours: 5.0 },
  bestRun: 3,
  bestNight: { avgScore: 7.4, win: true, at: new Date('2026-12-04T02:11:00Z') },
  mvps: [
    { gameName: 'mimumashin', mvps: 3 },
    { gameName: 'bibi', mvps: 2 },
    { gameName: 'fumu', mvps: 1 },
  ],
})

const leaderboardView = (): LeaderboardView => ({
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
})

const recordsView = (): RecordsView => ({
  rows: [
    { label: 'Highest performance score', gameName: 'fumu', value: '8.4', setAt: new Date(Date.now() - 5 * 86_400_000) },
    { label: 'Most kills', gameName: 'bibi', value: '19 kills', setAt: new Date(Date.now() - 2 * 86_400_000) },
    { label: 'Longest win streak', gameName: 'notkael', value: '3 wins', setAt: new Date(Date.now() - 86_400_000) },
    { label: 'Most MVPs', gameName: 'bibi', value: '8 MVPs', setAt: new Date(Date.now() - 86_400_000) },
  ],
})

/* ----------------------------------------------------------------- render */

await mkdir(OUT, { recursive: true })

const squad = await squadView()
const written: string[] = []

const png = async (name: string, bytes: Buffer): Promise<void> => {
  const path = `${OUT}/${name}.png`
  await writeFile(path, bytes)
  written.push(`${path} (${(bytes.length / 1024).toFixed(0)} KB)`)
}

const json = async (name: string, value: unknown): Promise<void> => {
  const path = `${OUT}/${name}.json`
  await writeFile(path, JSON.stringify(value, null, 2))
  written.push(path)
}

// Style one: embeds.
await json('squad-report.embed', squadReport(squad).toJSON())
await json('session-recap.embed', sessionRecap(recapView()).toJSON())
await json('weekly-awards.embed', weeklyAwardsEmbed(awardsView()).toJSON())
for (const [name, view] of Object.entries(alertViews())) {
  await json(`${name}.embed`, highlightAlert(view).toJSON())
}

// Style two: Components V2.
await json('squad-report.container', (await squadReportContainer(squad)).toJSON())
await json('session-recap.container', sessionRecapContainer(recapView()).toJSON())
await json('squad-table.container', (await squadTableContainer(squadTableView())).toJSON())
await json('profile.container', (await profileContainer(profileView())).toJSON())
for (const [name, view] of Object.entries(alertViews())) {
  await json(`${name}.container`, (await highlightContainer(view)).toJSON())
}
await json('rate.container', (await rateContainer(rateView())).toJSON())
await json('duo-board.container', duoBoardContainer(duoBoardView()).toJSON())
await json('duo-detail.container', (await duoDetailContainer(duoDetailView())).toJSON())
await json('stack.container', (await stackContainer(stackView())).toJSON())
await json('leaderboard.container', leaderboardContainer(leaderboardView()).toJSON())
await json('records.container', recordsContainer(recordsView()).toJSON())
await json('squad-table.embed', squadTableEmbed(squadTableView()).toJSON())
await json('profile.embed', profileEmbed(profileView()).toJSON())
await json('duo-detail.embed', duoDetailEmbed(duoDetailView()).toJSON())
await json('leaderboard.embed', leaderboardEmbed(leaderboardView()).toJSON())
await json('rate.embed', rateEmbed(rateView()).toJSON())

// Style three: rendered cards.
const started = Date.now()
await png('squad-report', await squadReportImage(squad))
await png('weekly-awards', await weeklyAwardsImage(awardsView()))
const renderMs = Date.now() - started

for (const line of written) logger.info({ file: line }, 'wrote')
logger.info({ renderMs, style: env.REPORT_STYLE }, 'preview rendered')

/* ------------------------------------------------------------------- post */

if (shouldPost) {
  const client = new Client({ intents: [GatewayIntentBits.Guilds] })
  await client.login(env.DISCORD_TOKEN)
  setPosterClient(client)

  await post(BOT_TEST_CHANNEL, { kind: 'embed', embed: squadReport(squad) })
  await post(BOT_TEST_CHANNEL, { kind: 'container', container: await squadReportContainer(squad) })
  await post(BOT_TEST_CHANNEL, {
    kind: 'image',
    png: await squadReportImage(squad),
    name: 'squad-report.png',
  })
  await post(BOT_TEST_CHANNEL, {
    kind: 'container',
    container: sessionRecapContainer(recapView()),
  })
  await post(BOT_TEST_CHANNEL, {
    kind: 'image',
    png: await weeklyAwardsImage(awardsView()),
    name: 'weekly-awards.png',
  })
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
  await post(BOT_TEST_CHANNEL, { kind: 'container', container: await stackContainer(stackView()) })
  await post(BOT_TEST_CHANNEL, { kind: 'container', container: leaderboardContainer(leaderboardView()) })
  await post(BOT_TEST_CHANNEL, { kind: 'container', container: recordsContainer(recordsView()) })

  logger.info({ channelId: BOT_TEST_CHANNEL }, 'preview posted')
  await client.destroy()
}
