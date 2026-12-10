/**
 * A single transparent gallery image keeps the five portraits, player names
 * and roles aligned when Discord scales the card.
 */
import satori from 'satori'
import { Resvg } from '@resvg/resvg-js'
import { championIconData, dataDragonVersion } from './champions.ts'
import { loadFonts } from './fonts.ts'
import { logger } from '../../logger.ts'
import { lineupRoleLabel, type LineupPortrait } from '../embeds.ts'
import { INK, plain } from './tokens.ts'

const CANVAS_WIDTH = 1_000
const CANVAS_HEIGHT = 202
const COLUMN_WIDTH = 174
const ICON = 110
const RADIUS = 20
const CACHE_SIZE = 64

export const stripName = 'lineup.png'

/** Distinct filename per lineup page so Discord never reuses a cached image on edit. */
export function stripNameFor(page?: number): string {
  return !page || page <= 0 ? stripName : `lineup-${page + 1}.png`
}

const strips = new Map<string, Buffer | null>()

export async function championStrip(players: readonly LineupPortrait[]): Promise<Buffer | null> {
  if (players.length === 0) return null

  const version = await dataDragonVersion()
  const key = JSON.stringify([version, players])
  const cached = strips.get(key)
  if (cached !== undefined) return cached

  let png: Buffer | null = null
  try {
    const sources = await Promise.all(players.map((player) => championIconData(player.champion)))
    if (sources.every((src) => src === null)) return null

    const node = {
      type: 'div',
      props: {
        style: {
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '14px',
          fontFamily: 'Inter',
        },
        children: players.map((player, index) => {
          const src = sources[index]
          const name = plain(player.gameName) || player.gameName || 'Unknown'
          const role = lineupRoleLabel(player.role)
          const portrait = src ? {
            type: 'img',
            props: { src, width: ICON, height: ICON, style: { borderRadius: RADIUS } },
          } : {
            type: 'div',
            props: {
              style: {
                width: ICON, height: ICON, borderRadius: RADIUS, backgroundColor: INK.panel,
                color: INK.text, display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 40,
              },
              children: plain(player.champion).slice(0, 1),
            },
          }

          return {
            type: 'div',
            props: {
              style: {
                width: COLUMN_WIDTH, display: 'flex', flexDirection: 'column',
                alignItems: 'center', gap: '8px',
              },
              children: [
                portrait,
                {
                  type: 'div',
                  props: {
                    style: {
                      width: COLUMN_WIDTH, backgroundColor: INK.panel, borderRadius: 12,
                      display: 'flex', flexDirection: 'column', alignItems: 'center',
                      padding: '5px 0',
                    },
                    children: [
                      {
                        type: 'div',
                        props: {
                          style: {
                            display: 'flex', color: INK.text, fontWeight: 700,
                            fontSize: Math.min(23, Math.floor(240 / [...name].length)),
                          },
                          children: name,
                        },
                      },
                      {
                        type: 'div',
                        props: {
                          style: { display: 'flex', color: INK.dim, fontSize: 16 },
                          children: role,
                        },
                      },
                    ],
                  },
                },
              ],
            },
          }
        }),
      },
    }

    const svg = await satori(node as unknown as Parameters<typeof satori>[0], {
      width: CANVAS_WIDTH,
      height: CANVAS_HEIGHT,
      fonts: (await loadFonts()) as Parameters<typeof satori>[1]['fonts'],
    })

    png = Buffer.from(new Resvg(svg, {
      fitTo: { mode: 'width', value: CANVAS_WIDTH * 2 },
      background: 'rgba(0,0,0,0)',
    }).render().asPng())
  } catch (error) {
    logger.warn({ error }, 'champion strip could not be drawn')
  }

  if (strips.size >= CACHE_SIZE) {
    const oldest = strips.keys().next().value
    if (oldest !== undefined) strips.delete(oldest)
  }
  strips.set(key, png)
  return png
}
