import { ImageResponse } from 'next/og'
import { AWARDS_TIME_ZONE } from '../../src/features/awardRules.ts'
import type { MomentCard } from './board.ts'
import { championName, loadingUrl } from './ddragon.ts'

/** Wide, so Discord shows it at a size that fits a channel. A bare card would fill the screen. */
const SIZE = { width: 1100, height: 700 }

/**
 * A font with just the letters this card needs. Player names can be in any
 * script, and the whole of a font that covers them is several megabytes.
 */
async function font(name: string, weight: 400 | 500 | 700, letters: string) {
  const query = new URLSearchParams({ family: `${name}:wght@${weight}`, text: [...new Set(letters)].join('') })
  const css = await (await fetch(`https://fonts.googleapis.com/css2?${query}`)).text()
  const url = /src: url\((.+?)\) format\('(?:opentype|truetype)'\)/.exec(css)?.[1]
  if (!url) throw new Error(`No font file for ${name}`)
  return { name, weight, style: 'normal' as const, data: await (await fetch(url)).arrayBuffer() }
}

const day = (at: string): string =>
  new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: AWARDS_TIME_ZONE })

/** The card as the binder shows it, in front of the avatar's black and crimson hood. */
export async function cardImage(card: MomentCard & { readonly quote: string | null }): Promise<ImageResponse> {
  const title = card.title.toUpperCase()
  const who = `${card.player} on ${championName(card.champion)}`
  const detail = `${card.detail} · ${day(card.playedAt)}`
  const quote = card.quote && `“${card.quote}”`
  const letters = `${title}${card.player}${card.line}${who}${detail}${quote ?? ''}No. ×0123456789`

  return new ImageResponse(
    (
      <div style={{ display: 'flex', width: '100%', height: '100%', color: '#fff', fontFamily: 'Barlow', background: 'linear-gradient(90deg, #0b0b0d 46%, #880015 46%)' }}>
        <div style={{ display: 'flex', width: 506, alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ display: 'flex', flexDirection: 'column', position: 'relative', width: 392, padding: 14, color: '#0b0b0d', background: card.gold ? 'linear-gradient(160deg, #fff7a8, #ffffff 45%, #ffe34d)' : '#fff', border: '6px solid #0b0b0d', borderRadius: 26, transform: 'rotate(-3deg)', boxShadow: '0 0 0 4px #fff, 0 18px 40px rgba(0,0,0,.6)' }}>
            <div style={{ display: 'flex', position: 'relative', width: 352, height: 372, border: '4px solid #0b0b0d', borderRadius: 14, overflow: 'hidden' }}>
              <img src={loadingUrl(card.champion)} width={344} height={626} alt="" style={{ marginTop: -48 }} />
              <div style={{ display: 'flex', position: 'absolute', top: 10, right: 10, padding: '2px 12px', borderRadius: 8, background: '#0b0b0d', color: '#fff', fontSize: 24, fontWeight: 700 }}>No. {card.number}</div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', margin: '-28px 8px 12px', padding: '8px 6px 11px', background: card.color, border: '4px solid #0b0b0d', borderRadius: 14, fontFamily: 'Dela Gothic One', fontSize: title.length > 12 ? 26 : title.length > 10 ? 28 : 32 }}>{title}</div>
            <div style={{ display: 'flex', padding: '0 8px', fontSize: 30, lineHeight: 1.15, fontWeight: 700 }}>{card.line}</div>
            <div style={{ display: 'flex', padding: '4px 8px 0', fontSize: 25, fontWeight: 500 }}>{who}</div>
            {card.times > 1 && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'absolute', top: -26, left: -26, width: 78, height: 78, borderRadius: 39, background: '#fff200', border: '5px solid #0b0b0d', fontSize: 34, fontWeight: 700 }}>×{card.times}</div>
            )}
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', width: 594, padding: '0 44px 0 40px' }}>
          <div style={{ display: 'flex', fontFamily: 'Dela Gothic One', fontSize: card.player.length > 11 ? 50 : 66, lineHeight: 1.1 }}>{card.player}</div>
          <div style={{ display: 'flex', marginTop: 14, fontSize: 38, lineHeight: 1.2, fontWeight: 700, color: '#fff200' }}>{card.line}</div>
          <div style={{ display: 'flex', marginTop: 10, fontSize: 29, fontWeight: 500, color: '#f3cdd3' }}>{detail}</div>
          {quote && <div style={{ display: 'flex', marginTop: 34, paddingLeft: 20, borderLeft: '6px solid #00a2e8', fontSize: 36, lineHeight: 1.25, fontWeight: 500 }}>{quote}</div>}
        </div>
      </div>
    ),
    {
      ...SIZE,
      fonts: await Promise.all([
        font('Dela Gothic One', 400, letters), font('Barlow', 500, letters), font('Barlow', 700, letters),
      ]),
      headers: { 'Cache-Control': 'public, max-age=3600', 'X-Robots-Tag': 'noindex' },
    },
  )
}
