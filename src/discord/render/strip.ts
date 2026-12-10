/**
 * A row of champion portraits, composed into one small image.
 *
 * Discord gives no size control over a media gallery: it lays the items out
 * itself, and five of them come back as two large tiles over three, filling
 * the card. The only way to put five small portraits on one line is to hand
 * Discord a single picture that already *is* that line.
 *
 * So the portraits are drawn into a wide, short canvas with the row centred.
 * Discord scales any gallery image to the width of the container, which means
 * the icons' apparent size is set by how much of the canvas they occupy —
 * a 1000px canvas holding a 640px row renders them at roughly 60px.
 *
 * Unlike the rest of the container renderer this does fetch bytes, because
 * satori cannot lay out a remote image. Data Dragon is a CDN with no key and
 * no rate limit, portraits are cached for the life of the process, and the
 * composed strip is cached per lineup — so a repeated `/stack` draws nothing.
 */
import satori from 'satori'
import { Resvg } from '@resvg/resvg-js'
import { championIconData, dataDragonVersion, preloadPortraits } from './champions.ts'
import { loadFonts } from './fonts.ts'
import { logger } from '../../logger.ts'

/** Canvas, in the units satori lays out in. Wider than the row on purpose. */
const CANVAS_WIDTH = 1_000
const ICON = 110
const GAP = 24
const RADIUS = 20

export const stripName = 'lineup.png'

const strips = new Map<string, Buffer | null>()

/** The portraits a strip is of, as one cache key. */
const keyFor = (version: string, champions: readonly string[]): string =>
  `${version}:${champions.join(',')}`

/**
 * Draw the champions as one centred row.
 *
 * Returns null when nothing could be drawn — a caller then falls back to a
 * plain media gallery rather than losing the card.
 */
export async function championStrip(champions: readonly string[]): Promise<Buffer | null> {
  if (champions.length === 0) return null

  const version = await dataDragonVersion()
  const key = keyFor(version, champions)
  const cached = strips.get(key)
  if (cached !== undefined) return cached

  try {
    await preloadPortraits(champions)
    const sources = await Promise.all(champions.map((name) => championIconData(name)))
    const drawable = sources.filter((source): source is string => source !== null)
    if (drawable.length === 0) throw new Error('no portraits available')

    const height = ICON + GAP

    const node = {
      type: 'div',
      props: {
        style: {
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: `${GAP}px`,
        },
        children: drawable.map((src) => ({
          type: 'img',
          props: {
            src,
            width: ICON,
            height: ICON,
            style: { borderRadius: `${RADIUS}px` },
          },
        })),
      },
    }

    const svg = await satori(node as unknown as Parameters<typeof satori>[0], {
      width: CANVAS_WIDTH,
      height,
      fonts: (await loadFonts()) as Parameters<typeof satori>[1]['fonts'],
    })

    // Transparent, so the strip sits on the container's own background
    // whatever theme the reader is in.
    const png = Buffer.from(
      new Resvg(svg, {
        fitTo: { mode: 'width', value: CANVAS_WIDTH },
        background: 'rgba(0,0,0,0)',
      })
        .render()
        .asPng(),
    )

    strips.set(key, png)
    return png
  } catch (error) {
    logger.warn({ error, champions }, 'champion strip could not be drawn')
    strips.set(key, null)
    return null
  }
}
