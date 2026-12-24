import type { ImageResponse } from 'next/og'
import type { RankUpCard } from '../../src/features/rankUp.ts'
import type { RoadCard } from '../../src/features/road.ts'
import { roadStage, roadStats, recentForm, tierName, type Step } from '../../src/features/roadRules.ts'
import { championName, tileUrl } from './ddragon.ts'
import { Art, Card, DISPLAY, INK, Splash, WIDTH, YELLOW as GOLD, fit, picture, snug } from './picture-parts.tsx'

const STAT_COLORS = ['#ffffff', '#00a2e8', '#22b14c']

/** The climb, one step for each division or tier, with a face standing on one of them. */
const Stairs = ({ steps, champion, skin, width }: { steps: readonly Step[]; champion: string; skin: number; width: number }) => {
  const gap = 7
  const wide = Math.floor((width - gap * (steps.length - 1)) / steps.length)
  const rise = Math.floor(116 / Math.max(1, steps.length - 1))
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap, height: 246 }}>
      {steps.map((step, n) => {
        const goal = n === steps.length - 1
        // Drawn twice, dark on the part that is filled and white on the rest.
        const label = (color: string) => (
          <div style={{ display: 'flex', position: 'absolute', left: 0, bottom: 6, width: wide - 10, justifyContent: 'center', whiteSpace: 'nowrap', color, fontSize: snug(step.label, wide - 18, 25), fontWeight: 700 }}>{step.label}</div>
        )
        return (
          <div key={step.label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: wide }}>
            {step.standing && (
              <div style={{ display: 'flex', width: 72, height: 72, marginBottom: 5, border: `5px solid ${GOLD}`, borderRadius: 36, overflow: 'hidden', boxShadow: `0 0 0 4px ${INK}` }}>
                <Art src={tileUrl(champion, skin)} width={62} height={62} />
              </div>
            )}
            <div style={{ display: 'flex', position: 'relative', width: wide, height: 52 + n * rise, alignItems: 'flex-end', justifyContent: 'center', border: `5px solid ${INK}`, borderRadius: 13, overflow: 'hidden', background: goal ? 'linear-gradient(180deg, #fff200, #ffb400)' : 'rgba(11,11,13,.5)' }}>
              {goal && <div style={{ display: 'flex', paddingBottom: 6, whiteSpace: 'nowrap', color: INK, fontFamily: DISPLAY, fontSize: fit(step.label, wide - 18, 27) }}>{step.label}</div>}
              {!goal && label('#fff')}
              {!goal && step.filled > 0 && (
                <div style={{ display: 'flex', position: 'absolute', left: 0, bottom: 0, width: Math.max(1, Math.round((wide - 10) * step.filled)), height: 42 + n * rise, background: '#fff', overflow: 'hidden' }}>{label(INK)}</div>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

const Numbers = ({ stats }: { stats: readonly { readonly value: string; readonly label: string }[] }) => (
  <div style={{ display: 'flex', gap: 12, marginTop: 20 }}>
    {stats.map(({ value, label }, n) => (
      <div key={label} style={{ display: 'flex', flexDirection: 'column', flex: 1, alignItems: 'center', padding: '4px 6px 9px', color: INK, background: STAT_COLORS[n], border: `5px solid ${INK}`, borderRadius: 16 }}>
        <div style={{ display: 'flex', fontFamily: DISPLAY, fontSize: 40, lineHeight: 1.15 }}>{value}</div>
        <div style={{ display: 'flex', fontSize: 23, fontWeight: 700 }}>{label}</div>
      </div>
    ))}
  </div>
)

/** `/road` and `/donnie`: their card, the stairs with them on one, their numbers and their latest games. */
export async function roadImage(card: RoadCard): Promise<ImageResponse | null> {
  const { owner, gameName, champion, skin, frame, road, form, games, voice, quote } = card
  // Without a rank or a game there is no climb to draw, and the bot says it in words.
  if (!road || !champion || games.length === 0) return null

  const [big, after] = road.toGo === 0
    ? [tierName(road.goal).toUpperCase(), voice ? 'he made it' : 'reached']
    : [`${road.toGo} LP`, 'to go']
  const recent = recentForm(games, form.winStreak)
  const best = form.best && { ...form.best, kda: `${form.best.kills}/${form.best.deaths}/${form.best.assists}` }

  return picture(
    <div style={{ display: 'flex', position: 'relative', width: '100%', height: '100%', color: '#fff', fontFamily: 'Barlow', background: INK }}>
      <div style={{ display: 'flex', position: 'absolute', top: 0, left: 0 }}><Splash champion={champion} skin={skin} width={WIDTH} height={596} /></div>
      <div style={{ display: 'flex', position: 'absolute', top: 0, left: 0, width: WIDTH, height: 596, background: 'linear-gradient(100deg, rgba(11,11,13,.62) 0%, rgba(136,0,21,.86) 42%, rgba(200,20,30,.86) 74%, rgba(255,127,39,.9) 100%)' }} />

      <div style={{ display: 'flex', position: 'absolute', top: 0, left: 0, width: 420, height: 596, alignItems: 'center', justifyContent: 'center' }}>
        <Card champion={champion} skin={skin} frame={frame} gold name={gameName} sub={`${road.rank} · ${road.lp} LP`} quote={quote && `“${quote}”`} ribbon={{ text: roadStage(road.toGo, voice), color: '#ed1c24' }} width={350} art={quote ? 296 : 340} tilt={-3} />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', position: 'absolute', top: 0, left: 434, width: 624, height: 596, paddingTop: 28 }}>
        <div style={{ display: 'flex', fontSize: 29, fontWeight: 700, color: '#ffe3b0' }}>{`${owner}’s road to ${tierName(road.goal)}`}</div>
        <div style={{ display: 'flex', height: 130, alignItems: 'baseline' }}>
          <div style={{ display: 'flex', fontFamily: DISPLAY, fontSize: fit(big, 440, 118), lineHeight: 1.1, whiteSpace: 'nowrap', color: GOLD, textShadow: `5px 5px 0 ${INK}` }}>{big}</div>
          <div style={{ display: 'flex', marginLeft: 16, fontSize: 40, fontWeight: 700, whiteSpace: 'nowrap' }}>{after}</div>
        </div>
        <div style={{ display: 'flex', marginTop: 6 }}><Stairs steps={road.steps} champion={champion} skin={skin} width={624} /></div>
        <Numbers stats={roadStats(form)} />
      </div>

      <div style={{ display: 'flex', position: 'absolute', top: 596, left: 0, width: WIDTH, height: 304, padding: '18px 36px 0', background: INK }}>
        {best && (
          <div style={{ display: 'flex', flexDirection: 'column', width: 296, marginRight: 26 }}>
            <div style={{ display: 'flex', height: 48, fontSize: 30, fontWeight: 700 }}>{voice ? `“${voice.best}”` : 'Best game'}</div>
            <div style={{ display: 'flex', position: 'relative', width: 296, height: 208, border: `5px solid ${GOLD}`, borderRadius: 16, overflow: 'hidden' }}>
              <Splash champion={best.champion} width={286} height={198} />
              <div style={{ display: 'flex', flexDirection: 'column', position: 'absolute', left: 0, bottom: 0, width: 286, padding: '44px 13px 9px', background: 'linear-gradient(rgba(0,0,0,0), rgba(0,0,0,.93) 62%)' }}>
                <div style={{ display: 'flex', fontFamily: DISPLAY, fontSize: best.kda.length > 7 ? 38 : 44, lineHeight: 1.1 }}>{best.kda}</div>
                <div style={{ display: 'flex', fontSize: 24, fontWeight: 700, color: GOLD }}>{`${voice ? 'Best game: ' : 'on '}${championName(best.champion)}`}</div>
              </div>
            </div>
          </div>
        )}
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', height: 48, alignItems: 'baseline', fontSize: 30, fontWeight: 700 }}>
            <div style={{ display: 'flex' }}>{voice ? `“${voice.games}”` : 'Latest games'}</div>
            <div style={{ display: 'flex', marginLeft: 10, fontSize: 25, fontWeight: 500, color: '#c3c3c3' }}>{recent}</div>
          </div>
          <div style={{ display: 'flex', gap: 9 }}>
            {[...games].reverse().map((game) => <GameTile key={game.startedAt.getTime()} game={game} width={134} height={208} />)}
          </div>
        </div>
      </div>
    </div>,
    { height: 900 },
  )
}

/** One game: the champion, the KDA, and a W when it was won. */
export const GameTile = ({ game, width, height }: {
  game: { readonly champion: string; readonly win: boolean; readonly kills: number; readonly deaths: number; readonly assists: number }
  width: number
  height: number
}) => (
  <div style={{ display: 'flex', position: 'relative', width, height, border: `5px solid ${game.win ? GOLD : '#5b5b63'}`, borderRadius: 14, overflow: 'hidden', background: INK }}>
    <Art src={tileUrl(game.champion)} width={width - 10} height={height - 10} />
    <div style={{ display: 'flex', position: 'absolute', left: 0, bottom: 0, width: width - 10, justifyContent: 'center', padding: '34px 0 7px', fontSize: width < 130 ? 25 : 29, fontWeight: 700, color: '#fff', background: 'linear-gradient(rgba(0,0,0,0), rgba(0,0,0,.93) 58%)' }}>{`${game.kills}/${game.deaths}/${game.assists}`}</div>
    {game.win && <div style={{ display: 'flex', position: 'absolute', top: 0, left: 0, padding: '1px 9px 4px', color: INK, background: GOLD, borderRadius: '0 0 11px 0', fontFamily: DISPLAY, fontSize: 22 }}>W</div>}
  </div>
)

/** Each tier has a colour of its own behind it. */
const TIER_COLORS: Record<string, string> = {
  BRONZE: '#b97a57', SILVER: '#7f7f8c', GOLD: '#d99a00', PLATINUM: '#1f9d9d', EMERALD: '#22b14c', DIAMOND: '#3f7be0',
  MASTER: '#a349a4', GRANDMASTER: '#ed1c24', CHALLENGER: '#00a2e8',
}

/** Someone at a rank they had not reached before. A whole new tier gets its name in the biggest type there is. */
export async function rankUpImage(card: RankUpCard): Promise<ImageResponse | null> {
  if (!card.champion) return null
  const { champion, skin, frame, gameName, rank, tier, newTier, from, stats, steps, quote } = card
  const color = TIER_COLORS[tier] ?? '#880015'
  const big = newTier ? tierName(tier).toUpperCase() : rank.toUpperCase()

  return picture(
    <div style={{ display: 'flex', position: 'relative', width: '100%', height: '100%', color: '#fff', fontFamily: 'Barlow', background: INK }}>
      <div style={{ display: 'flex', position: 'absolute', top: 0, left: 0 }}><Splash champion={champion} skin={skin} width={WIDTH} height={700} /></div>
      <div style={{ display: 'flex', position: 'absolute', top: 0, left: 0, width: WIDTH, height: 700, background: `linear-gradient(100deg, rgba(11,11,13,.55) 0%, ${color} 78%)`, opacity: 0.92 }} />
      <div style={{ display: 'flex', width: 440, height: '100%', alignItems: 'center', justifyContent: 'center' }}>
        <Card champion={champion} skin={skin} frame={frame} gold name={gameName} sub={rank} quote={quote && `“${quote}”`} ribbon={{ text: newTier ? 'NEW TIER' : 'NEW HIGH', color: GOLD }} width={366} art={quote ? 330 : 390} tilt={-3} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', width: 640, height: '100%', paddingRight: 36 }}>
        <div style={{ display: 'flex', fontSize: 31, fontWeight: 700 }}>{card.queue}</div>
        <div style={{ display: 'flex', fontFamily: DISPLAY, fontSize: fit(big, 580, 140), lineHeight: 1.12, whiteSpace: 'nowrap', textShadow: `6px 6px 0 ${INK}` }}>{big}</div>
        <div style={{ display: 'flex', fontSize: 36, fontWeight: 700 }}>{`Up from ${from}`}</div>
        {steps.length > 0 && <div style={{ display: 'flex', marginTop: 10 }}><Stairs steps={steps} champion={champion} skin={skin} width={604} /></div>}
        <Numbers stats={stats} />
      </div>
    </div>,
  )
}
