import { ImageResponse } from 'next/og'
import type { DonnieCard } from '../../src/features/donnie.ts'
import { DONNIE_QUOTES, donnieStage, donnieStats, goldSteps, recentForm } from '../../src/features/goldRules.ts'
import { fonts } from './card-image.tsx'
import { championName, loadingUrl, splashUrl, tileUrl } from './ddragon.ts'

const INK = '#0b0b0d'
const GOLD = '#fff200'
const STAT_COLORS = ['#ffffff', '#00a2e8', '#22b14c']
const DISPLAY = 'Dela Gothic One'

/** `/donnie`: his card, the stairs to Gold with him on them, his numbers and his latest games. */
export async function donnieImage({ gameName, champion, road, form, games }: DonnieCard): Promise<ImageResponse | null> {
  // Without a rank or a game there is no climb to draw, and the bot says it in words.
  if (!road || !champion || games.length === 0) return null

  const stage = donnieStage(road.toGo)
  const [big, after] = road.toGo === 0 ? ['GOLD', 'he made it'] : [`${road.toGo} LP`, 'to go']
  const rank = `${road.rank} · ${road.lp} LP`
  const stats = donnieStats(form)
  const steps = goldSteps(road)
  const recent = recentForm(games, form.winStreak)
  const best = form.best && {
    ...form.best,
    kda: `${form.best.kills}/${form.best.deaths}/${form.best.assists}`,
    name: `Best game: ${championName(form.best.champion)}`,
  }
  const letters = [
    stage, gameName, big, after, rank, recent, best?.name, ...Object.values(DONNIE_QUOTES),
    ...stats.flatMap(({ value, label }) => [value, label]), ...steps.map((step) => step.label),
    'Donnie’s road to Gold “”/0123456789W',
  ].join('')

  return new ImageResponse(
    (
      <div style={{ display: 'flex', position: 'relative', width: '100%', height: '100%', color: '#fff', fontFamily: 'Barlow', background: INK }}>
        <img src={splashUrl(champion)} width={1100} height={649} alt="" style={{ position: 'absolute', top: 0, left: 0 }} />
        <div style={{ display: 'flex', position: 'absolute', top: 0, left: 0, width: 1100, height: 649, background: 'linear-gradient(100deg, rgba(11,11,13,.62) 0%, rgba(136,0,21,.86) 42%, rgba(200,20,30,.86) 74%, rgba(255,127,39,.9) 100%)' }} />

        <div style={{ display: 'flex', position: 'absolute', top: 0, left: 0, width: 420, height: 596, alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ display: 'flex', flexDirection: 'column', width: 350, padding: 13, color: INK, background: 'linear-gradient(160deg, #fff7a8, #ffffff 45%, #ffe34d)', border: `6px solid ${INK}`, borderRadius: 26, transform: 'rotate(-3deg)', boxShadow: '0 0 0 4px #fff, 0 18px 40px rgba(0,0,0,.6)' }}>
            <div style={{ display: 'flex', width: 312, height: 318, border: `4px solid ${INK}`, borderRadius: 14, overflow: 'hidden' }}>
              <img src={loadingUrl(champion)} width={304} height={553} alt="" style={{ marginTop: -28 }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', margin: '-26px 4px 0', padding: '7px 0 10px', color: '#fff', background: '#ed1c24', border: `4px solid ${INK}`, borderRadius: 14, fontFamily: DISPLAY, fontSize: 20 }}>{stage}</div>
            <div style={{ display: 'flex', margin: '9px 7px 0', fontFamily: DISPLAY, fontSize: gameName.length > 11 ? 27 : 38, lineHeight: 1.1 }}>{gameName}</div>
            <div style={{ display: 'flex', margin: '3px 7px 0', fontSize: 24, fontWeight: 700, color: '#5b5b63' }}>{rank}</div>
            <div style={{ display: 'flex', margin: '9px 7px 3px', paddingLeft: 12, borderLeft: '5px solid #ed1c24', fontSize: 25, fontWeight: 700 }}>{`“${DONNIE_QUOTES.intro}”`}</div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', position: 'absolute', top: 0, left: 434, width: 624, height: 596, paddingTop: 28 }}>
          <div style={{ display: 'flex', fontSize: 29, fontWeight: 700, color: '#ffe3b0' }}>Donnie’s road to Gold</div>
          <div style={{ display: 'flex', height: 130, alignItems: 'baseline' }}>
            <div style={{ display: 'flex', fontFamily: DISPLAY, fontSize: big.length > 6 ? 82 : big.length > 5 ? 98 : 118, lineHeight: 1.1, whiteSpace: 'nowrap', color: GOLD, textShadow: `5px 5px 0 ${INK}` }}>{big}</div>
            <div style={{ display: 'flex', marginLeft: 16, fontSize: 40, fontWeight: 700, whiteSpace: 'nowrap' }}>{after}</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 7, height: 240, marginTop: 12 }}>
            {steps.map((step, n) => (
              <div key={step.label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 119 }}>
                {step.standing && (
                  <div style={{ display: 'flex', width: 72, height: 72, marginBottom: 5, border: `5px solid ${GOLD}`, borderRadius: 36, overflow: 'hidden', boxShadow: `0 0 0 4px ${INK}` }}>
                    <img src={tileUrl(champion)} width={62} height={62} alt="" />
                  </div>
                )}
                <div style={{ display: 'flex', position: 'relative', width: 119, height: 52 + n * 29, alignItems: 'flex-end', justifyContent: 'center', border: `5px solid ${INK}`, borderRadius: 13, overflow: 'hidden', background: n === 4 ? 'linear-gradient(180deg, #fff200, #ffb400)' : 'rgba(11,11,13,.5)' }}>
                  {n < 4 && <div style={{ display: 'flex', position: 'absolute', top: 0, left: 0, width: Math.round(109 * step.filled), height: 200, background: '#fff' }} />}
                  <div style={{ display: 'flex', paddingBottom: 6, color: n === 4 || step.filled > 0.5 ? INK : '#fff', ...(n === 4 ? { fontFamily: DISPLAY, fontSize: 27 } : { fontSize: 25, fontWeight: 700 }) }}>{step.label}</div>
                </div>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 12, marginTop: 20 }}>
            {stats.map(({ value, label }, n) => (
              <div key={label} style={{ display: 'flex', flexDirection: 'column', flex: 1, alignItems: 'center', padding: '4px 6px 9px', color: INK, background: STAT_COLORS[n], border: `5px solid ${INK}`, borderRadius: 16 }}>
                <div style={{ display: 'flex', fontFamily: DISPLAY, fontSize: 40, lineHeight: 1.15 }}>{value}</div>
                <div style={{ display: 'flex', fontSize: 23, fontWeight: 700 }}>{label}</div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', position: 'absolute', top: 596, left: 0, width: 1100, height: 304, padding: '18px 36px 0', background: INK }}>
          {best && (
            <div style={{ display: 'flex', flexDirection: 'column', width: 296, marginRight: 26 }}>
              <div style={{ display: 'flex', height: 48, fontSize: 30, fontWeight: 700 }}>{`“${DONNIE_QUOTES.best}”`}</div>
              <div style={{ display: 'flex', position: 'relative', width: 296, height: 208, border: `5px solid ${GOLD}`, borderRadius: 16, overflow: 'hidden' }}>
                <img src={splashUrl(best.champion)} width={336} height={198} alt="" style={{ position: 'absolute', top: 0, left: -25 }} />
                <div style={{ display: 'flex', flexDirection: 'column', position: 'absolute', left: 0, bottom: 0, width: 286, padding: '44px 13px 9px', background: 'linear-gradient(rgba(0,0,0,0), rgba(0,0,0,.93) 62%)' }}>
                  <div style={{ display: 'flex', fontFamily: DISPLAY, fontSize: best.kda.length > 7 ? 38 : 44, lineHeight: 1.1 }}>{best.kda}</div>
                  <div style={{ display: 'flex', fontSize: 24, fontWeight: 700, color: GOLD }}>{best.name}</div>
                </div>
              </div>
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', height: 48, alignItems: 'baseline', fontSize: 30, fontWeight: 700 }}>
              <div style={{ display: 'flex' }}>{`“${DONNIE_QUOTES.games}”`}</div>
              <div style={{ display: 'flex', marginLeft: 10, fontSize: 25, fontWeight: 500, color: '#c3c3c3' }}>{recent}</div>
            </div>
            <div style={{ display: 'flex', gap: 9 }}>
              {[...games].reverse().map((game) => (
                <div key={game.startedAt.getTime()} style={{ display: 'flex', position: 'relative', width: 134, height: 208, border: `5px solid ${game.win ? GOLD : '#5b5b63'}`, borderRadius: 14, overflow: 'hidden' }}>
                  <img src={loadingUrl(game.champion)} width={128} height={233} alt="" style={{ position: 'absolute', top: -14, left: -2 }} />
                  <div style={{ display: 'flex', position: 'absolute', left: 0, bottom: 0, width: 124, justifyContent: 'center', padding: '34px 0 7px', fontSize: 29, fontWeight: 700, background: 'linear-gradient(rgba(0,0,0,0), rgba(0,0,0,.93) 58%)' }}>{`${game.kills}/${game.deaths}/${game.assists}`}</div>
                  {game.win && <div style={{ display: 'flex', position: 'absolute', top: 0, left: 0, padding: '1px 9px 4px', color: INK, background: GOLD, borderRadius: '0 0 11px 0', fontFamily: DISPLAY, fontSize: 22 }}>W</div>}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    ),
    {
      width: 1100,
      height: 900,
      fonts: await fonts(letters),
      headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' },
    },
  )
}
