import { ImageResponse } from 'next/og'
import type { ReactElement, ReactNode } from 'react'
import { loadingUrl } from './ddragon.ts'

/** What every picture is made of: the avatar's black and crimson, MS Paint's colours, and one card. */
export const INK = '#0b0b0d'
export const CRIMSON = '#880015'
export const YELLOW = '#fff200'
export const BLUE = '#00a2e8'
export const DISPLAY = 'Dela Gothic One'

/**
 * A font with just the letters a picture needs. Player names can be in any
 * script, and the whole of a font that covers them is several megabytes.
 */
async function font(name: string, weight: 400 | 500 | 700, letters: string) {
  const query = new URLSearchParams({ family: `${name}:wght@${weight}`, text: [...new Set(letters)].join('') })
  const css = await (await fetch(`https://fonts.googleapis.com/css2?${query}`)).text()
  const url = /src: url\((.+?)\) format\('(?:opentype|truetype)'\)/.exec(css)?.[1]
  if (!url) throw new Error(`No font file for ${name}`)
  return { name, weight, style: 'normal' as const, data: await (await fetch(url)).arrayBuffer() }
}

const PRIVATE = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' }

/** Wide, so Discord shows it at a size that fits a channel. A bare card would fill the screen. */
export async function picture(
  drawing: ReactElement,
  { letters, height = 700, headers = PRIVATE }: {
    /** Every letter in it. One left out is drawn in a different font. */
    readonly letters: string
    readonly height?: number
    readonly headers?: Record<string, string>
  },
): Promise<ImageResponse> {
  const [display, medium, bold] = await Promise.all([
    font(DISPLAY, 400, letters), font('Barlow', 500, letters), font('Barlow', 700, letters),
  ])
  return new ImageResponse(drawing, { width: 1100, height, headers, fonts: [display, medium, bold] })
}

/** The largest size, up to `max`, at which a line of the display font fits in `room`. */
export function fit(text: string, room: number, max: number): number {
  // Roughly how wide each letter is, measured against its height. CJK letters are square.
  const width = [...text].reduce(
    (sum, letter) => sum + (letter.codePointAt(0)! >= 0x2e80 ? 1 : /[ .,:/1iljt|I]/.test(letter) ? 0.45 : /[A-Z]/.test(letter) ? 0.92 : 0.8),
    0,
  )
  return Math.min(max, Math.floor(room / Math.max(width, 1)))
}

export interface CardProps {
  readonly champion: string | null
  readonly name: string
  readonly sub?: string | null
  /** Their KDA in the game the card is about. */
  readonly kda?: string | null
  readonly quote?: string | null
  readonly ribbon?: { readonly text: string; readonly color: string } | null
  readonly width: number
  /** How tall the champion's picture is. */
  readonly art: number
  readonly tilt: number
  /** How far down it sits, and how far over the card before it, for a hand of cards. */
  readonly drop?: number
  readonly overlap?: number
}

/** A player's card, the same one the page shows. */
export function Card({ champion, name, kda, sub, quote, ribbon, width, art, tilt, drop = 0, overlap = 0 }: CardProps) {
  // Everything on it scales with its width; 372 is a card on its own.
  const at = (size: number): number => Math.round((size * width) / 372)
  const [border, padding] = [Math.max(5, at(6)), at(14)]
  const inside = width - 2 * (border + padding)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', width, marginTop: drop, marginLeft: -overlap, padding, color: INK, background: '#fff', border: `${border}px solid ${INK}`, borderRadius: at(26), transform: `rotate(${tilt}deg)`, boxShadow: '0 0 0 4px #fff, 0 18px 40px rgba(0,0,0,.6)' }}>
      <div style={{ display: 'flex', width: inside, height: art, border: `4px solid ${INK}`, borderRadius: at(14), overflow: 'hidden', background: '#c3c3c3' }}>
        {champion && <img src={loadingUrl(champion)} width={inside - 8} height={Math.round((inside - 8) * 1.818)} alt="" style={{ marginTop: -Math.round(inside * 0.12) }} />}
      </div>
      {ribbon && (
        <div style={{ display: 'flex', justifyContent: 'center', margin: `${-at(28)}px ${at(8)}px 0`, padding: `${at(7)}px 0 ${at(10)}px`, background: ribbon.color, border: `4px solid ${INK}`, borderRadius: at(14), fontFamily: DISPLAY, fontSize: fit(ribbon.text, inside - at(56), Math.max(20, at(30))), whiteSpace: 'nowrap' }}>{ribbon.text}</div>
      )}
      <div style={{ display: 'flex', padding: `${at(10)}px ${at(8)}px 0`, fontFamily: DISPLAY, fontSize: fit(name, inside - at(16), at(40)), lineHeight: 1.15, whiteSpace: 'nowrap' }}>{name}</div>
      {kda && <div style={{ display: 'flex', padding: `${at(2)}px ${at(8)}px 0`, fontSize: Math.max(25, at(32)), fontWeight: 700, whiteSpace: 'nowrap' }}>{kda}</div>}
      {sub && <div style={{ display: 'flex', padding: `${at(3)}px ${at(8)}px 0`, fontSize: Math.max(20, at(25)), fontWeight: 700, color: '#5b5b63', whiteSpace: 'nowrap' }}>{sub}</div>}
      {quote && <div style={{ display: 'flex', margin: `${at(10)}px ${at(8)}px ${at(4)}px`, paddingLeft: 12, borderLeft: `5px solid ${BLUE}`, fontSize: at(25), lineHeight: 1.2, fontWeight: 500 }}>{quote}</div>}
    </div>
  )
}

/** Cards on the black side, everything else on the crimson one. */
export const Split = ({ left, cards, children }: { left: number; cards: ReactNode; children: ReactNode }) => (
  <div style={{ display: 'flex', width: '100%', height: '100%', color: '#fff', fontFamily: 'Barlow', background: CRIMSON }}>
    <div style={{ display: 'flex', width: left, height: '100%', alignItems: 'center', justifyContent: 'center', background: INK }}>{cards}</div>
    <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', width: 1100 - left, padding: '0 42px' }}>{children}</div>
  </div>
)

/** A small line, one thing in very large type, and what it means. */
export const Headline = ({ above, big, below, room, size = 112 }: { above: string; big: string; below: string; room: number; size?: number }) => (
  <div style={{ display: 'flex', flexDirection: 'column' }}>
    <div style={{ display: 'flex', fontSize: 30, fontWeight: 700, color: '#f3cdd3' }}>{above}</div>
    <div style={{ display: 'flex', fontFamily: DISPLAY, fontSize: fit(big, room, size), lineHeight: 1.18, whiteSpace: 'nowrap' }}>{big}</div>
    <div style={{ display: 'flex', fontSize: 36, fontWeight: 700, color: YELLOW }}>{below}</div>
  </div>
)

export const Stats = ({ stats }: { stats: readonly { readonly value: string; readonly label: string }[] }) => (
  <div style={{ display: 'flex', gap: 14, marginTop: 36 }}>
    {stats.map(({ value, label }) => (
      <div key={label} style={{ display: 'flex', flexDirection: 'column', flex: 1, alignItems: 'center', padding: '10px 6px 13px', color: INK, background: '#fff', border: `4px solid ${INK}`, borderRadius: 16 }}>
        <div style={{ display: 'flex', fontFamily: DISPLAY, fontSize: 42, lineHeight: 1.15 }}>{value}</div>
        <div style={{ display: 'flex', fontSize: 23, fontWeight: 500, whiteSpace: 'nowrap' }}>{label}</div>
      </div>
    ))}
  </div>
)
