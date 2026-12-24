import { ImageResponse } from 'next/og'
import { isValidElement, type FC, type ReactElement, type ReactNode } from 'react'
import { FRAMES, type FrameKey } from '../../src/features/frameRules.ts'
import { inkOn } from '../../src/features/momentRules.ts'
import { splashUrl, tileUrl } from './ddragon.ts'
import { JESTER } from './jester.ts'

/** What every picture is made of: the avatar's black and crimson, MS Paint's colours, and one card. */
export const INK = '#0b0b0d'
export const CRIMSON = '#880015'
export const YELLOW = '#fff200'
export const BLUE = '#00a2e8'
export const PINK = '#f3cdd3'
export const DISPLAY = 'Dela Gothic One'

/** Wide, so Discord shows it at a size that fits a channel. A bare card would fill the screen. */
export const WIDTH = 1100

/**
 * A font with just the letters a picture needs. Player names can be in any
 * script, and the whole of a font that covers them is several megabytes.
 */
async function font(name: string, weight: 400 | 500 | 700, letters: string) {
  const query = new URLSearchParams({ family: `${name}:wght@${weight}`, text: letters })
  const css = await (await fetch(`https://fonts.googleapis.com/css2?${query}`)).text()
  const url = /src: url\((.+?)\) format\('(?:opentype|truetype)'\)/.exec(css)?.[1]
  if (!url) throw new Error(`No font file for ${name}`)
  return { name, weight, style: 'normal' as const, data: await (await fetch(url)).arrayBuffer() }
}

/** Every letter in a drawing. One that is missing from the font would be drawn in another. */
function lettersIn(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(lettersIn).join('')
  if (!isValidElement<{ children?: ReactNode }>(node)) return ''
  // The parts below are plain functions, so what they draw can be read the same way.
  return typeof node.type === 'function'
    ? lettersIn((node.type as FC<typeof node.props>)(node.props) as ReactNode)
    : lettersIn(node.props.children)
}

const PRIVATE = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' }

export async function picture(
  drawing: ReactElement,
  { height = 700, headers = PRIVATE }: { readonly height?: number; readonly headers?: Record<string, string> } = {},
): Promise<ImageResponse> {
  const letters = [...new Set(lettersIn(drawing))].join('')
  const [display, medium, bold] = await Promise.all([
    font(DISPLAY, 400, letters), font('Barlow', 500, letters), font('Barlow', 700, letters),
  ])
  return new ImageResponse(drawing, { width: WIDTH, height, headers, fonts: [display, medium, bold] })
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

/** The same for a line of the body font, which is narrower. */
export const snug = (text: string, room: number, max: number): number => Math.min(max, Math.floor(room / (text.length * 0.52)))

/** A drawing the picture engine has no words for, such as a line chart. */
export const svg = (width: number, height: number, inside: string): string =>
  `data:image/svg+xml;base64,${Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${inside}</svg>`,
  ).toString('base64')}`

/** A champion filling a box, cut to the middle of the art. */
export const Art = ({ src, width, height }: { src: string; width: number; height: number }) => (
  <img src={src} width={width} height={height} alt="" style={{ objectFit: 'cover' }} />
)

/** Splash art filling a wide box. It is 1215 by 717, and the faces are near the top of it. */
export const Splash = ({ champion, skin = 0, width, height }: { champion: string; skin?: number; width: number; height: number }) => {
  const scale = Math.max(width / 1215, height / 717)
  const [wide, tall] = [Math.ceil(1215 * scale), Math.ceil(717 * scale)]
  return (
    <div style={{ display: 'flex', position: 'relative', width, height, overflow: 'hidden' }}>
      <img src={splashUrl(champion, skin)} width={wide} height={tall} alt="" style={{ position: 'absolute', top: Math.round((height - tall) * 0.2), left: Math.round((width - wide) / 2) }} />
    </div>
  )
}

export interface CardProps {
  readonly champion: string | null
  readonly skin?: number
  readonly name: string
  /** What the card is about, in bold: a KDA, or "8 solo kills". */
  readonly line?: string | null
  readonly sub?: string | null
  readonly quote?: string | null
  readonly ribbon?: { readonly text: string; readonly color: string } | null
  readonly frame?: FrameKey | null
  readonly gold?: boolean
  /** In the corner of the art: "No. 29". */
  readonly tag?: string | null
  readonly width: number
  /** How tall the champion's picture is. */
  readonly art: number
  readonly tilt: number
  /** How far down it sits, and how far over the card before it. */
  readonly drop?: number
  readonly overlap?: number
  /** How much of its right side the next card hides. The words keep clear of it. */
  readonly covered?: number
}

/** A player's card, the same one the page shows. */
export function Card({ champion, skin = 0, name, line, sub, quote, ribbon, frame, gold, tag, width, art, tilt, drop = 0, overlap = 0, covered = 0 }: CardProps) {
  // Everything on it scales with its width; 372 is a card on its own.
  const at = (size: number): number => Math.round((size * width) / 372)
  const ring = frame ? Math.max(8, at(15)) : 0
  const [border, padding] = [Math.max(5, at(6)), at(14)]
  const inside = width - 2 * (ring + border + padding)
  const room = inside - at(16) - covered
  const face = (
    <div style={{ display: 'flex', flexDirection: 'column', width: width - 2 * ring, padding, color: INK, background: gold ? 'linear-gradient(160deg, #fff7a8, #ffffff 45%, #ffe34d)' : '#fff', border: `${border}px solid ${INK}`, borderRadius: at(26) }}>
      <div style={{ display: 'flex', position: 'relative', width: inside, height: art, border: `4px solid ${INK}`, borderRadius: at(14), overflow: 'hidden', background: champion ? INK : '#c3c3c3' }}>
        {champion && <Art src={tileUrl(champion, skin)} width={inside - 8} height={art - 8} />}
        {tag && <div style={{ display: 'flex', position: 'absolute', top: 8, right: 8, padding: '1px 11px 3px', borderRadius: 8, background: INK, color: '#fff', fontSize: 24, fontWeight: 700 }}>{tag}</div>}
      </div>
      {ribbon && (
        <div style={{ display: 'flex', justifyContent: 'center', margin: `${-at(28)}px ${at(8)}px 0`, padding: `${at(7)}px 0 ${at(10)}px`, color: inkOn(ribbon.color), background: ribbon.color, border: `4px solid ${INK}`, borderRadius: at(14), fontFamily: DISPLAY, fontSize: fit(ribbon.text, inside - at(56), Math.max(20, at(30))), whiteSpace: 'nowrap' }}>{ribbon.text}</div>
      )}
      <div style={{ display: 'flex', padding: `${at(10)}px ${at(8)}px 0`, fontFamily: DISPLAY, fontSize: fit(name, room, at(40)), lineHeight: 1.15, whiteSpace: 'nowrap' }}>{name}</div>
      {line && <div style={{ display: 'flex', padding: `${at(2)}px ${at(8)}px 0`, fontSize: snug(line, room, Math.max(25, at(32))), fontWeight: 700, whiteSpace: 'nowrap' }}>{line}</div>}
      {sub && <div style={{ display: 'flex', padding: `${at(3)}px ${at(8)}px 0`, fontSize: snug(sub, room, Math.max(20, at(25))), fontWeight: 700, color: '#5b5b63', whiteSpace: 'nowrap' }}>{sub}</div>}
      {quote && <div style={{ display: 'flex', margin: `${at(10)}px ${at(8)}px ${at(4)}px`, paddingLeft: 12, borderLeft: `5px solid ${BLUE}`, fontSize: at(25), lineHeight: 1.2, fontWeight: 500 }}>{quote}</div>}
    </div>
  )
  return (
    <div style={{ display: 'flex', width, marginTop: drop, marginLeft: -overlap, padding: ring, ...(frame ? fill(FRAMES[frame].fill) : {}), borderRadius: at(26) + ring, transform: `rotate(${tilt}deg)`, boxShadow: '0 0 0 4px #fff, 0 18px 40px rgba(0,0,0,.6)' }}>{face}</div>
  )
}

/** A hand of cards: the middle one highest, the others leaning away from it. */
export const Hand = ({ cards, height, lean = 2.5, fall = 13 }: {
  cards: readonly Omit<CardProps, 'tilt' | 'drop'>[]
  height: number
  lean?: number
  /** How much lower each card sits than the one nearer the middle. */
  fall?: number
}) => (
  <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-start', gap: 12, height, paddingTop: 12 }}>
    {cards.map((card, n) => {
      const off = n - (cards.length - 1) / 2
      return <Card key={card.name} {...card} tilt={off * lean} drop={Math.round(Math.abs(off) * fall)} />
    })}
  </div>
)

/** Five fit side by side. Fewer of them can be bigger. */
const HAND = [340, 340, 268, 244, 220, 196]
export const handWidth = (cards: number): number => HAND[Math.min(cards, HAND.length - 1)]!

/** One row of up to five, or two that are as even as they can be. */
export const handRows = <T,>(cards: readonly T[]): (readonly T[])[] => {
  const half = Math.ceil(cards.length / 2)
  return cards.length <= 5 ? [cards] : [cards.slice(0, half), cards.slice(half)]
}

/** The engine wants a flat colour and a gradient under different names. */
export const fill = (background: string): { backgroundColor?: string; backgroundImage?: string } =>
  background.startsWith('#') ? { backgroundColor: background } : { backgroundImage: background }

/** Black behind the top of the cards, crimson under them. */
export const Hood = ({ at, children }: { at: number; children: ReactNode }) => (
  <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', color: '#fff', fontFamily: 'Barlow', background: `linear-gradient(180deg, ${INK} ${at}px, ${CRIMSON} ${at}px)` }}>{children}</div>
)

/** Cards on the black side, everything else on the other one. */
export const Split = ({ left, cards, color = CRIMSON, children }: { left: number; cards: ReactNode; color?: string; children: ReactNode }) => (
  <div style={{ display: 'flex', width: '100%', height: '100%', color: inkOn(color), fontFamily: 'Barlow', background: color }}>
    <div style={{ display: 'flex', width: left, height: '100%', alignItems: 'center', justifyContent: 'center', background: INK }}>{cards}</div>
    <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', width: WIDTH - left, padding: '0 42px' }}>{children}</div>
  </div>
)

/** A small line, one thing in very large type, and what it means. */
export const Headline = ({ above, big, below, room, size = 112 }: { above: string; big: string; below: string; room: number; size?: number }) => (
  <div style={{ display: 'flex', flexDirection: 'column' }}>
    <div style={{ display: 'flex', fontSize: 30, fontWeight: 700, color: PINK }}>{above}</div>
    <div style={{ display: 'flex', fontFamily: DISPLAY, fontSize: fit(big, room, size), lineHeight: 1.18, whiteSpace: 'nowrap' }}>{big}</div>
    <div style={{ display: 'flex', fontSize: 36, fontWeight: 700, color: YELLOW }}>{below}</div>
  </div>
)

export const Stats = ({ stats, top = 36 }: { stats: readonly { readonly value: string; readonly label: string }[]; top?: number }) => (
  <div style={{ display: 'flex', gap: 14, marginTop: top }}>
    {stats.map(({ value, label }) => (
      <div key={label} style={{ display: 'flex', flexDirection: 'column', flex: 1, alignItems: 'center', padding: '10px 6px 13px', color: INK, background: '#fff', border: `4px solid ${INK}`, borderRadius: 16 }}>
        <div style={{ display: 'flex', fontFamily: DISPLAY, fontSize: 42, lineHeight: 1.15 }}>{value}</div>
        <div style={{ display: 'flex', fontSize: 23, fontWeight: 500, whiteSpace: 'nowrap' }}>{label}</div>
      </div>
    ))}
  </div>
)

const TAIL = svg(28, 34, '<path d="M0 0L28 17L0 34Z" fill="#fff"/>')

/** The bot's own face, saying one thing. The bubble points at him. */
export const Says = ({ line, width }: { line: string; width: number }) => (
  <div style={{ display: 'flex', alignItems: 'center' }}>
    <div style={{ display: 'flex', width: width - 151, padding: '16px 26px 20px', color: INK, background: '#fff', borderRadius: 24, fontSize: line.length <= 50 ? 36 : line.length <= 100 ? 31 : 27, lineHeight: 1.22, fontWeight: 700 }}>{line}</div>
    <img src={TAIL} width={28} height={34} alt="" />
    <img src={JESTER} width={117} height={166} alt="" style={{ marginLeft: 6 }} />
  </div>
)

/** How far a goal has come. */
export const Bar = ({ have, need, height = 24 }: { have: number; need: number; height?: number }) => (
  <div style={{ display: 'flex', height, marginTop: 6, background: '#fff', border: `4px solid ${INK}`, borderRadius: height / 2, overflow: 'hidden' }}>
    <div style={{ display: 'flex', width: `${Math.min(100, (100 * have) / need)}%`, height: height - 8, background: BLUE }} />
  </div>
)
