/**
 * Render every surface, in every form, without touching Discord.
 *
 * Runs on the sample data in `web/lib/sampleViews.ts`, so it needs no database
 * and no Riot key — which is the point: a pentakill and the year in review have
 * never fired in a real server, and this is the only way to look at them before
 * they do. It is also where the README screenshots and demo videos come from.
 *
 * ```
 * npm run preview                 # the messages as JSON, and every picture as a PNG
 * npm run preview:post            # also post them into the bot test server
 * ```
 *
 * `--post` goes to BOT_TEST_CHANNEL below and nowhere else. Previews are
 * noisy by nature and the other server has people reading it.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { Client, GatewayIntentBits, type ContainerBuilder } from 'discord.js'
import { env } from '../src/env.ts'
import { logger } from '../src/logger.ts'
import { RECORD_LABELS, formatRecordValue } from '../src/features/alertRules.ts'
import {
  duoDetailEmbed,
  highlightAlert,
  momentAlert,
  profileEmbed,
  rateEmbed,
  roadEmbed,
  sessionRecap,
  squadReport,
  weeklyAwardsEmbed,
  wrappedEmbed,
  type DuoBoardView,
  type DuoDetailView,
  type RateView,
  type RecordsView,
  type RoadView,
} from '../src/discord/embeds.ts'
import {
  duoBoardContainer,
  duoDetailContainer,
  highlightContainer,
  profileContainer,
  rateContainer,
  recordsContainer,
  roadContainer,
  sessionRecapContainer,
  squadReportContainer,
  stackContainer,
  weeklyAwardsContainer,
  wrappedContainer,
} from '../src/discord/render/container.ts'
import { cardEditorContainer, momentContainer } from '../src/discord/render/cardEditor.ts'
import { addBoardButton, addBoardLine, type BoardTarget } from '../src/discord/render/boardLinks.ts'
import {
  awardsPicture,
  duoPicture,
  pictureContainer,
  profilePicture,
  rankUpPicture,
  ratePicture,
  recapPicture,
  recordsPicture,
  reportPicture,
  roadPicture,
  stackPicture,
  wrappedPicture,
  type Picture,
} from '../src/discord/render/pictures.ts'
import { COLORS, championName, opggProfileUrl } from '../src/discord/render/tokens.ts'
import { describeBuild } from '../src/discord/render/build.ts'
import { championTags } from '../src/discord/render/championEmoji.ts'
import { championIconUrl } from '../src/discord/render/champions.ts'
import { post, setPosterClient } from '../src/discord/poster.ts'
import * as sample from '../web/lib/sampleViews.ts'

/** The bot test server's channel. Previews never go anywhere else. */
const BOT_TEST_CHANNEL = '1578357068124127354'

const OUT = 'preview'
const shouldPost = process.argv.includes('--post')

/* ------------------------------------------------ what only the words need */

/** A real Sona build, drawn as icons when `npm run emoji:sync` has run. */
const build = await describeBuild({
  keystone: 8214, secondaryTree: 8300, spells: [4, 3],
  items: [3870, 3158, 6617, 3504], trinket: 3364,
})
const opggUrl = opggProfileUrl('fumu', 'aeri')

const rate: RateView = {
  ...sample.lastGame, tagLine: 'aeri', badge: 'MVP', build, opggUrl,
  scoring: {
    combat: 0.82, vision: 0.94, objectives: 0.56, utility: 0.88, phases: { early: 0.68, mid: 0.81 }, championSampleSize: 28,
  },
  killParticipation: 0.88, damageShare: 0.07, csPerMinute: 1.0, visionPerMinute: 2.13,
  startedAt: new Date(Date.now() - 2 * 86_400_000),
}

const duoBoard: DuoBoardView = {
  crowned: { nameA: 'bibi', nameB: 'fumu', games: 24, wins: 15, losses: 9, avgScore: 6.4 },
  pairs: [
    { nameA: 'bibi', nameB: 'notkael', games: 9, wins: 6, losses: 3, avgScore: 6.9 },
    { nameA: 'mimumashin', nameB: 'Graupel', games: 4, wins: 2, losses: 2, avgScore: 5.8 },
  ],
  minGamesToCrown: 3,
}

const duoDetail: DuoDetailView = {
  ...duoBoard.crowned!,
  bestGame: { ...sample.duo.best!, championA: 'Ekko', championB: 'Sona' },
}

const records: RecordsView = {
  rows: sample.records.map(({ key, gameName, value, champion, setAt }) => ({
    label: RECORD_LABELS[key], gameName, setAt,
    value: `${formatRecordValue(key, value)}${champion ? ` on ${championName(champion)}` : ''}`,
  })),
}

const withTags = async (road: typeof sample.road): Promise<RoadView> => {
  const tags = await championTags(road.games.map((game) => game.champion))
  return { ...road, games: road.games.map((game, n) => ({ ...game, championTag: tags[n] ?? game.champion })) }
}
const [road, donnie] = [await withTags(sample.road), await withTags(sample.donnie)]

/* ----------------------------------------------------------------- render */

await mkdir(OUT, { recursive: true })
const written: string[] = []

const json = async (name: string, value: unknown): Promise<void> => {
  const path = `${OUT}/${name}.json`
  await writeFile(path, JSON.stringify(value, null, 2))
  written.push(path)
}

/** Cards as they look in a server whose web page is on. */
const PAGE = { base: 'https://rift-recap.example', webToken: 'sample' }
const linked = (container: ContainerBuilder, to: BoardTarget): ContainerBuilder => {
  addBoardLine({ kind: 'container', container }, PAGE, to)
  return container
}
const withButton = (container: ContainerBuilder, to: BoardTarget): ContainerBuilder => {
  addBoardButton({ kind: 'container', container }, PAGE, to)
  return container
}

// What people normally see: a picture, and what goes under it. The pictures
// themselves are drawn by `web/scripts/pictures.tsx`, under the same names.
const drawn = (picture: Picture): ContainerBuilder => pictureContainer('attachment://card.png', picture)
const pictures: Readonly<Record<string, ContainerBuilder>> = {
  'squad-report': withButton(drawn(reportPicture(PAGE, 'm', sample.comebackReport)), 'games'),
  'aram-report': withButton(drawn(reportPicture(PAGE, 'm', sample.aramReport)), 'games'),
  moment: withButton(momentContainer(sample.momentDrop, 'attachment://card.png'), 'binder'),
  'rank-up': withButton(drawn(rankUpPicture(PAGE, {
    puuid: 'p', queue: 'RANKED_SOLO_5x5', gameName: sample.rankUp.gameName, from: sample.rankUp.from, to: sample.rankUp.rank,
  })), 'cards'),
  'session-recap': withButton(drawn(recapPicture(PAGE, 's', sample.nightRecap)), 'games'),
  'solo-recap': withButton(drawn(recapPicture(PAGE, 's', sample.soloRecap)), 'games'),
  'weekly-awards': withButton(drawn(awardsPicture(PAGE, 0, sample.weekAwards)), 'week'),
  'wrapped-everyone': withButton(drawn(wrappedPicture(PAGE, sample.serverYear)), 'cards'),
  wrapped: linked(drawn(wrappedPicture(PAGE, sample.year, 'p')), 'cards'),
  profile: linked(drawn(profilePicture(PAGE, 'p', sample.profile)), sample.profile),
  rate: linked(drawn(ratePicture(PAGE, 'p', sample.lastGame, { build, opggUrl })), sample.profile),
  road: linked(drawn(roadPicture(PAGE, 'p', road)), road),
  donnie: linked(drawn(roadPicture(PAGE, 'p', donnie)), donnie),
  duo: linked(drawn(duoPicture(PAGE, sample.duo, { others: duoBoard.pairs })), 'duos'),
  stack: linked(drawn(stackPicture(PAGE, sample.stack)), 'games'),
  records: linked(drawn(recordsPicture(PAGE, records)), 'records'),
}
for (const [name, container] of Object.entries(pictures)) await json(`${name}.picture`, container.toJSON())

// The same in words, for a server with no page or a site that does not answer.
const words: Record<string, ContainerBuilder> = {
  'squad-report': withButton(await squadReportContainer(sample.comebackReport), 'games'),
  'aram-report': withButton(await squadReportContainer(sample.aramReport), 'games'),
  'session-recap': withButton(await sessionRecapContainer(sample.nightRecap), 'games'),
  'solo-recap': withButton(await sessionRecapContainer(sample.soloRecap), 'games'),
  'weekly-awards': withButton(await weeklyAwardsContainer(sample.weekAwards), 'week'),
  wrapped: linked(wrappedContainer(sample.year), 'cards'),
  profile: linked(profileContainer(sample.profile), sample.profile),
  rate: linked(await rateContainer(rate), rate),
  road: linked(await roadContainer(road), road),
  donnie: linked(await roadContainer(donnie), donnie),
  'duo-board': linked(duoBoardContainer(duoBoard), 'duos'),
  'duo-detail': linked(await duoDetailContainer(duoDetail), 'duos'),
  stack: linked(await stackContainer(sample.stack), 'games'),
  records: linked(recordsContainer(records), 'records'),
  card: linked(cardEditorContainer(sample.cardEditor), sample.cardEditor),
}
for (const [name, view] of Object.entries(sample.alerts)) {
  const card = await highlightContainer(view)
  words[name] = view.accent === COLORS.record ? withButton(card, 'records') : card
}
for (const [name, container] of Object.entries(words)) await json(`${name}.container`, container.toJSON())

// And as embeds, the last resort.
const embeds = {
  'squad-report': squadReport(sample.comebackReport),
  'session-recap': sessionRecap(sample.nightRecap),
  'weekly-awards': weeklyAwardsEmbed(sample.weekAwards, await championIconUrl('Ekko')),
  moment: highlightAlert(momentAlert(sample.momentDrop)),
  road: roadEmbed(road),
  donnie: roadEmbed(donnie),
  wrapped: wrappedEmbed(sample.year),
  profile: profileEmbed(sample.profile),
  'duo-detail': duoDetailEmbed(duoDetail),
  rate: rateEmbed(rate),
  ...Object.fromEntries(Object.entries(sample.alerts).map(([name, view]) => [name, highlightAlert(view)])),
}
for (const [name, embed] of Object.entries(embeds)) await json(`${name}.embed`, embed.toJSON())

logger.info({ files: written.length, folder: OUT, style: env.REPORT_STYLE }, 'preview rendered')

/* ------------------------------------------------------------------- post */

if (shouldPost) {
  const client = new Client({ intents: [GatewayIntentBits.Guilds] })
  await client.login(env.DISCORD_TOKEN)
  setPosterClient(client)

  for (const [name, container] of Object.entries(pictures)) {
    const files = [{ name: 'card.png', attachment: await readFile(`${OUT}/${name}.png`) }]
    await post(BOT_TEST_CHANNEL, { kind: 'container', container, files })
  }
  for (const container of Object.values(words)) await post(BOT_TEST_CHANNEL, { kind: 'container', container })

  logger.info({ channelId: BOT_TEST_CHANNEL }, 'preview posted')
  await client.destroy()
}
