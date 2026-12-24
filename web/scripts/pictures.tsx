/**
 * Draws every picture from sample data into `preview/`, with no database, no
 * Discord and no site running. `npm run preview` in the root calls it.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import type { ImageResponse } from 'next/og'
import { MOMENTS } from '../../src/features/momentRules.ts'
import type { MomentDetail } from '../lib/board.ts'
import { cardImage, profileImage } from '../lib/card-image.tsx'
import { duoImage, rateImage, recordsImage, stackImage, wrappedImage } from '../lib/command-images.tsx'
import { awardsImage, recapImage, reportImage } from '../lib/post-images.tsx'
import { rankUpImage, roadImage } from '../lib/road-image.tsx'
import * as sample from '../lib/sampleViews.ts'

const OUT = new URL('../../preview/', import.meta.url)

const { kind, gameName, ...drop } = sample.momentDrop
const momentCard: MomentDetail = {
  ...drop, id: 'sample', player: gameName, title: MOMENTS[kind].title, color: MOMENTS[kind].color, gold: false, skin: 0,
  detail: '14/0/7 · Ranked Solo/Duo', playedAt: '2026-12-05T04:30:00Z', quote: 'mid gap', inServer: 6, friends: ['fumu'],
  story: 'They came back from 11 kills and 5,200 gold down at 22 minutes.',
}

const PICTURES: Readonly<Record<string, Promise<ImageResponse | null>>> = {
  'squad-report': reportImage(sample.comebackReport),
  'aram-report': reportImage(sample.aramReport),
  'session-recap': recapImage(sample.nightRecap),
  'solo-recap': recapImage(sample.soloRecap),
  'weekly-awards': awardsImage(sample.weekAwards),
  'rank-up': rankUpImage(sample.rankUp),
  moment: cardImage(momentCard),
  profile: profileImage(sample.profile),
  road: roadImage(sample.road),
  donnie: roadImage(sample.donnie),
  rate: rateImage(sample.lastGame),
  duo: duoImage(sample.duo),
  stack: stackImage(sample.stack),
  records: recordsImage(sample.records),
  wrapped: wrappedImage(sample.year),
  'wrapped-everyone': wrappedImage(sample.serverYear),
}

await mkdir(OUT, { recursive: true })
for (const [name, drawing] of Object.entries(PICTURES)) {
  const picture = await drawing
  if (!picture) throw new Error(`the sample for ${name} has nothing to draw`)
  await writeFile(new URL(`${name}.png`, OUT), Buffer.from(await picture.arrayBuffer()))
}
console.log(`drew ${Object.keys(PICTURES).length} pictures into preview/`)
