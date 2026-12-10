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
import { AttachmentBuilder, Client, GatewayIntentBits } from 'discord.js'
import { env } from '../src/env.ts'
import { logger } from '../src/logger.ts'
import { BADGES } from '../src/matches/badges.ts'
import { AWARD_EMOJI, AWARD_LABELS } from '../src/features/awardRules.ts'
import { RECORD_LABELS } from '../src/features/alertRules.ts'
import {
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
} from '../src/discord/render/container.ts'
import { COLORS } from '../src/discord/render/tokens.ts'
import { squadReportImage, weeklyAwardsImage } from '../src/discord/render/image.ts'
import { championIconUrl } from '../src/discord/render/champions.ts'
import { post, setPosterClient } from '../src/discord/poster.ts'
import { championStrip, stripName } from '../src/discord/render/strip.ts'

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
    { gameName: 'mimumashin', tagLine: 'NA1', champion: 'Fiora', role: 'TOP', kills: 9, deaths: 4, assists: 4, score: 6.3, badge: 'PLAYMAKER', isMvp: false, csPerMinute: 7.4, visionScore: 15, badgeLabel: '🤝 In the Fight' },
    { gameName: 'bibi', tagLine: 'NA0', champion: 'Ahri', role: 'MIDDLE', kills: 11, deaths: 3, assists: 2, score: 6.0, badge: 'DAMAGE_DEALER', isMvp: false, csPerMinute: 7.9, visionScore: 18, badgeLabel: '🔥 Big Damage' },
    { gameName: 'fumu', tagLine: 'aeri', champion: 'Hecarim', role: 'JUNGLE', kills: 4, deaths: 2, assists: 7, score: 4.4, badge: 'FRONTLINE', isMvp: false, csPerMinute: 5.2, visionScore: 21, badgeLabel: '🛡 Frontline' },
    { gameName: 'Graupel', tagLine: '11037', champion: 'Rell', role: 'UTILITY', kills: 0, deaths: 5, assists: 10, score: 3.8, badge: 'VISION_KING', isMvp: false, csPerMinute: 1.1, visionScore: 52, badgeLabel: `${BADGES.VISION_KING.emoji} ${BADGES.VISION_KING.label}` },
  ],
  mvpLine: '👑 MVP · notkael went 3/2/8 on Aphelios',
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
  rows: ([
    { key: 'BEST_SINGLE_GAME', subject: 'bibi', value: '8.8/10 on Ekko · 14 kills', champion: 'Ekko' },
    { key: 'LONGEST_WIN_STREAK', subject: 'bibi', value: '5 wins in a row' },
    { key: 'MOST_MVPS', subject: 'notkael', value: '4 MVPs' },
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
    detail: '**fumu** · Gold II · 34 LP · Ranked Solo/Duo',
    accent: COLORS.rankUp,
  },
  'server-record': {
    emoji: '📜',
    heading: 'NEW SERVER RECORD',
    detail: '**notkael** · Most kills in a game: 17 · previous record: 14',
    accent: COLORS.record,
  },
  milestone: {
    emoji: '🏅',
    heading: 'MILESTONE',
    detail: '**bibi** · Won on 5 champions',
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
    { label: BADGES.VISION_KING.label, emoji: BADGES.VISION_KING.emoji, count: 7 },
    { label: 'Frontline', emoji: '🛡', count: 2 },
    { label: BADGES.FARM_LORD.label, emoji: BADGES.FARM_LORD.emoji, count: 1 },
    { label: 'In the Fight', emoji: '🤝', count: 1 },
    { label: 'Objective Control', emoji: '🎯', count: 1 },
  ],
  milestones: ['10 ranked games', 'First MVP', 'Won on 5 champions'],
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
    names: ['Sam', 'Morgan', 'Casey', 'Alex', 'Jules'],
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
      mvpName: 'Alex',
      objectives: { kills: 29, dragons: 3, barons: 1, heralds: 1, towers: 8 },
      players: [
        { gameName: 'Alex', champion: 'Fiora', role: 'TOP', isMvp: true },
        { gameName: 'Jules', champion: 'MonkeyKing', role: 'JUNGLE' },
        { gameName: 'Casey', champion: 'Ezreal', role: 'MIDDLE' },
        { gameName: 'Sam', champion: 'Graves', role: 'BOTTOM' },
        { gameName: 'Morgan', champion: 'Rengar', role: 'UTILITY' },
      ],
    },
    crowned: false,
    isMostPlayed: true,
  },
  minGamesToCrown: 3,
  totals: { kills: 251, deaths: 270, assists: 406, objectives: 108, vision: 1675, hours: 5.0 },
  bestRun: 3,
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
})

const leaderboardView = (): LeaderboardView => ({
  rows: [
    { stat: 'mvps', gameName: 'bibi', value: 3 },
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

const recordsView = (): RecordsView => ({
  rows: [
    { label: RECORD_LABELS.HIGHEST_SCORE, gameName: 'fumu', value: '8.4', setAt: new Date(Date.now() - 5 * 86_400_000) },
    { label: RECORD_LABELS.MOST_KILLS, gameName: 'bibi', value: '19 kills', setAt: new Date(Date.now() - 2 * 86_400_000) },
    { label: RECORD_LABELS.LONGEST_WIN_STREAK, gameName: 'notkael', value: '3 wins', setAt: new Date(Date.now() - 86_400_000) },
    { label: RECORD_LABELS.MOST_MVPS, gameName: 'bibi', value: '8 MVPs', setAt: new Date(Date.now() - 86_400_000) },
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
const spotlight = spotlightView()
const spotlightPortrait = spotlight ? await championIconUrl(spotlight.champion) : undefined
await json('weekly-awards.embed', weeklyAwardsEmbed(awardsView(), spotlightPortrait).toJSON())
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
const stack = stackView()
const lineupStrip = await championStrip(stack.bestFive?.featuredGame?.players ?? [])
const stackCard = await stackContainer(stack, lineupStrip !== null)
await json('stack.container', stackCard.toJSON())
if (lineupStrip) await png(stripName.replace(/\.png$/, ''), lineupStrip)
const leaderboard = await leaderboardContainer(leaderboardView())
await json('leaderboard.container', leaderboard.toJSON())
await json('spotlight.container', spotlightContainer(spotlight, spotlightPortrait).toJSON())
await json('records.container', recordsContainer(recordsView()).toJSON())
await json('squad-table.embed', squadTableEmbed(squadTableView()).toJSON())
await json('profile.embed', profileEmbed(profileView()).toJSON())
await json('duo-detail.embed', duoDetailEmbed(duoDetailView()).toJSON())
await json('leaderboard.embed', leaderboardEmbed(leaderboardView()).toJSON())
await json('spotlight.embed', spotlightEmbed(spotlight, spotlightPortrait).toJSON())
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
  await post(BOT_TEST_CHANNEL, {
    kind: 'container',
    container: stackCard,
    ...(lineupStrip ? { files: [new AttachmentBuilder(lineupStrip, { name: stripName })] } : {}),
  })
  await post(BOT_TEST_CHANNEL, { kind: 'container', container: leaderboard })
  await post(BOT_TEST_CHANNEL, { kind: 'container', container: spotlightContainer(spotlight, spotlightPortrait) })
  await post(BOT_TEST_CHANNEL, { kind: 'container', container: recordsContainer(recordsView()) })

  logger.info({ channelId: BOT_TEST_CHANNEL }, 'preview posted')
  await client.destroy()
}
