import type { ImageResponse } from 'next/og'
import { duration, kda, proudRecord, proudScore, queueName, roleLabel } from '../../src/discord/render/tokens.ts'
import type { StackView } from '../../src/discord/embeds.ts'
import { CAREER_RECORDS, RECORD_UNITS, formatRecordValue, type RecordKey } from '../../src/features/alertRules.ts'
import type { DuoCard } from '../../src/features/duo.ts'
import { lineupHeading } from '../../src/features/duoRules.ts'
import type { LastGame } from '../../src/features/lastGame.ts'
import { MOMENTS } from '../../src/features/momentRules.ts'
import type { RecordHolder } from '../../src/features/records.ts'
import type { Wrapped } from '../../src/features/wrapped.ts'
import { championName, tileUrl } from './ddragon.ts'
import {
  Art, BLUE, CRIMSON, Card, DISPLAY, Hand, Headline, Hood, INK, PINK, Splash, Split, Stats, YELLOW, handRows, handWidth, picture, snug,
} from './picture-parts.tsx'

const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`

/** `/rate`: their last game, what they did best in it, and the card it earned or the next quest. */
export function rateImage(game: LastGame): Promise<ImageResponse> {
  const role = roleLabel(game.role)
  const champion = `${championName(game.champion)}${role ? ` · ${role}` : ''}`
  const above = `Last game · ${queueName(game.queueId)}`
  const below = `${game.win ? 'Win' : 'Loss'} · ${duration(game.durationS)}`
  // A low score makes way for another thing they did well.
  const shown = proudScore(game.score)
  const stats = [...(shown ? [{ value: shown, label: 'score' }] : []), ...game.standouts].slice(0, 3)
  const { card, quest } = game
  const [pill, note, color] = card
    ? ['+1 card', `${MOMENTS[card.kind].title}, No. ${card.number}`, YELLOW]
    : ['Quest', quest ? `${quest.label} · ${quest.have}/${quest.need}` : '', BLUE]
  const ribbon = card
    ? { text: MOMENTS[card.kind].title.toUpperCase(), color: MOMENTS[card.kind].color }
    : game.isMvp ? { text: 'MVP', color: YELLOW } : null

  return picture(
    <Split left={473} cards={<Card champion={game.champion} frame={game.frame} name={game.gameName} sub={champion} ribbon={ribbon} width={372} art={400} tilt={-2.5} />}>
      <Headline above={above} big={kda(game.kills, game.deaths, game.assists)} below={below} room={540} />
      <Stats stats={stats} />
      {note && (
        <div style={{ display: 'flex', alignItems: 'center', marginTop: 30, fontSize: 29, fontWeight: 700 }}>
          <div style={{ display: 'flex', marginRight: 14, padding: '3px 14px 5px', color: INK, background: color, border: `4px solid ${INK}`, borderRadius: 12, whiteSpace: 'nowrap' }}>{pill}</div>
          <div style={{ display: 'flex' }}>{note}</div>
        </div>
      )}
    </Split>,
  )
}

/** `/duo`: two cards side by side, how they do together and what they play. */
export function duoImage({ names, games, wins, losses, combo, best, crowned }: DuoCard): Promise<ImageResponse> {
  const record = proudRecord(wins, losses)
  const [above, big] = [crowned ? 'Best duo' : 'Duo', record ?? String(games)]
  const below = record ? `${count(games, 'game')} together` : `${games === 1 ? 'game' : 'games'} together`
  const picks = combo.champions.map(championName)
  // The cards are their best game together. With no such game they are the pair they pick most.
  const caption = 'Their best game together'
  const players = best?.players.length === 2 ? best.players : combo.champions.map((champion) => ({ champion, kda: null }))
  const together = proudRecord(combo.wins, combo.games - combo.wins)
  // Once is not a favourite.
  const favourite = combo.games > 1 && [
    'Favorite combo', picks.join(' + '), together ? `${together} together` : `${combo.games} games together`,
  ]

  return picture(
    <Split
      left={600}
      cards={
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start' }}>
            {names.map((name, n) => (
              <Card key={name} champion={players[n]!.champion} name={name} line={players[n]!.kda} sub={championName(players[n]!.champion)} width={276} art={300} tilt={n === 0 ? -6 : 5} drop={n === 0 ? 0 : 44} overlap={n === 0 ? 0 : 34} covered={n === 0 ? 40 : 0} />
            ))}
          </div>
          {best && <div style={{ display: 'flex', marginTop: 34, fontSize: 27, fontWeight: 700, color: '#c3c3c3' }}>{caption}</div>}
        </div>
      }
    >
      <Headline above={above} big={big} below={below} room={400} size={96} />
      {favourite && (
        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 44, fontSize: 27, fontWeight: 500 }}>
          <div style={{ display: 'flex' }}>{favourite[0]}</div>
          <div style={{ display: 'flex', margin: '4px 0', fontSize: 36, fontWeight: 700 }}>{favourite[1]}</div>
          <div style={{ display: 'flex', color: '#f3cdd3' }}>{favourite[2]}</div>
        </div>
      )}
    </Split>,
  )
}

/** `/stack`: five cards, Top to Support. Null for a five with no game to show. */
export async function stackImage({ bestFive, page = 0, totalLineups = 1 }: StackView): Promise<ImageResponse | null> {
  const game = bestFive?.featuredGame
  if (!bestFive || !game) return null

  const heading = lineupHeading(bestFive.crowned, page, totalLineups, bestFive.isMostPlayed)
  const title = `${count(bestFive.games, 'game')} together`
  const record = proudRecord(bestFive.wins, bestFive.losses)
  const done = game.objectives && [
    game.objectives.kills ? count(game.objectives.kills, 'kill') : null,
    game.objectives.dragons ? count(game.objectives.dragons, 'dragon') : null,
    game.objectives.barons ? count(game.objectives.barons, 'Baron') : null,
    game.objectives.towers ? count(game.objectives.towers, 'tower') : null,
  ].filter(Boolean).join(', ')
  const footer = [
    game.win ? 'Their best game: ' : 'Their latest game: ', done, game.durationS ? ` in ${duration(game.durationS)}` : '',
  ].join('')
  const roles = game.players.map((player) => roleLabel(player.role) ?? championName(player.champion))

  return picture(
    <Hood at={315}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: 136, padding: '20px 48px 0' }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: 30, fontWeight: 700, color: '#f3cdd3' }}>{heading}</div>
          <div style={{ display: 'flex', fontFamily: DISPLAY, fontSize: 46 }}>{title}</div>
        </div>
        {record && <div style={{ display: 'flex', fontFamily: DISPLAY, fontSize: record.includes('–') ? 80 : 56, whiteSpace: 'nowrap' }}>{record}</div>}
      </div>
      <Hand
        height={484}
        cards={game.players.map((player, n) => ({
          champion: player.champion, name: player.gameName, line: player.kda, sub: roles[n], width: 196, art: 252,
          ribbon: player.isMvp ? { text: 'MVP', color: YELLOW } : null,
        }))}
      />
      {done && <div style={{ display: 'flex', justifyContent: 'center', fontSize: 29, fontWeight: 700 }}>{footer}</div>}
    </Hood>,
  )
}

/** The first one gets the wide tile. */
const TILES: readonly RecordKey[] = [
  'MOST_KILLS', 'MOST_DAMAGE', 'HIGHEST_SCORE', 'MOST_ASSISTS', 'HIGHEST_VISION', 'BEST_CS_PER_MIN', 'MOST_OBJECTIVES',
]
const TOTALS: Partial<Record<RecordKey, string>> = {
  MOST_GAMES: 'games', MOST_MVPS: 'MVPs', LONGEST_WIN_STREAK: 'wins in a row',
}

/** `/records`: every record on the champion it was set on. Null before there are any. */
export async function recordsImage(held: readonly RecordHolder[]): Promise<ImageResponse | null> {
  const record = (key: RecordKey) => held.find((holder) => holder.key === key)
  const tiles = TILES.flatMap((key) => {
    const holder = record(key)
    return holder ? [{ ...holder, label: RECORD_UNITS[key] ?? '', text: formatRecordValue(key, holder.value) }] : []
  })
  if (tiles.length === 0) return null
  const totals = [...CAREER_RECORDS].reverse().flatMap((key) => {
    const holder = record(key)
    return holder ? [{ key, value: formatRecordValue(key, holder.value), note: `${TOTALS[key]} · ${holder.gameName}` }] : []
  })

  return picture(
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', padding: '26px 40px 0', color: '#fff', fontFamily: 'Barlow', background: CRIMSON }}>
      <div style={{ display: 'flex', fontFamily: DISPLAY, fontSize: 46 }}>Records to beat</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, width: 1020, height: 490, marginTop: 14 }}>
        {tiles.map((tile, n) => {
          const [width, wide] = [n === 0 ? 503 : 244, n === 0]
          return (
            <div key={tile.key} style={{ display: 'flex', position: 'relative', width, height: 238, border: `5px solid ${INK}`, borderRadius: 18, overflow: 'hidden', background: INK }}>
              {tile.champion && (wide
                ? <Splash champion={tile.champion} width={width - 10} height={228} />
                : <Art src={tileUrl(tile.champion)} width={width - 10} height={228} />)}
              <div style={{ display: 'flex', flexDirection: 'column', position: 'absolute', left: 0, bottom: 0, width: width - 10, padding: '46px 14px 9px', background: 'linear-gradient(rgba(0,0,0,0), rgba(0,0,0,.86) 50%)' }}>
                <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', marginRight: 8, fontFamily: DISPLAY, fontSize: wide ? 70 : 36, lineHeight: 1.1 }}>{tile.text}</div>
                  <div style={{ display: 'flex', fontSize: 24, fontWeight: 700 }}>{tile.label}</div>
                </div>
                <div style={{ display: 'flex', fontSize: 24, fontWeight: 700, color: YELLOW, whiteSpace: 'nowrap' }}>{tile.gameName}</div>
              </div>
            </div>
          )
        })}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 18, padding: '0 8px' }}>
        {totals.map((total) => (
          <div key={total.key} style={{ display: 'flex', alignItems: 'baseline', fontSize: 28, fontWeight: 500 }}>
            <div style={{ display: 'flex', marginRight: 9, fontFamily: DISPLAY, fontSize: 34 }}>{total.value}</div>
            <div style={{ display: 'flex' }}>{total.note}</div>
          </div>
        ))}
      </div>
    </div>,
  )
}

/** `/wrapped`: a whole year, for one player or for everyone. */
export function wrappedImage(year: Wrapped): Promise<ImageResponse> {
  const { faces, champions, highlights, stats } = year
  const [face] = faces
  const alone = faces.length === 1 && face
  const rows = handRows(faces)
  const width = rows.length > 1 ? 220 : handWidth(faces.length)
  const [art, rowHeight] = rows.length > 1 ? [176, 280] : [Math.round(width * 1.1), Math.round(width * 1.1) + 112]
  const cards = alone ? 420 : rows.length * rowHeight + 20
  return picture(
    <Hood at={190 + (alone ? 330 : cards / 2)}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: 190, padding: '16px 48px 0' }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: snug(`${year.name}’s year`, 560, 32), fontWeight: 700, color: PINK, whiteSpace: 'nowrap' }}>{`${year.name}’s year`}</div>
          <div style={{ display: 'flex', fontFamily: DISPLAY, fontSize: 112, lineHeight: 1.12, color: YELLOW }}>{String(year.year)}</div>
        </div>
        <div style={{ display: 'flex', gap: 40 }}>
          {[[year.games, 'games'], [year.hours, 'hours']].map(([value, label]) => (
            <div key={label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <div style={{ display: 'flex', fontFamily: DISPLAY, fontSize: 84, lineHeight: 1.1 }}>{String(value)}</div>
              <div style={{ display: 'flex', fontSize: 30, fontWeight: 700 }}>{label}</div>
            </div>
          ))}
        </div>
      </div>
      {!alone && (
        <div style={{ display: 'flex', flexDirection: 'column', height: cards }}>
          {rows.map((row, r) => <Hand key={r} height={rowHeight} lean={2} fall={9} cards={row.map((one) => ({ ...one, width, art }))} />)}
        </div>
      )}
      {alone && (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-start', height: cards, paddingTop: 18 }}>
          <Card {...face} width={330} art={270} tilt={-2} />
          <div style={{ display: 'flex', flexDirection: 'column', width: 560, marginLeft: 48 }}>
            <div style={{ display: 'flex', fontSize: 28, fontWeight: 700, color: PINK }}>Played most</div>
            <div style={{ display: 'flex', gap: 14, marginTop: 10 }}>
              {champions.map(({ champion, games }) => (
                <div key={champion} style={{ display: 'flex', flexDirection: 'column', width: 176 }}>
                  <div style={{ display: 'flex', width: 176, height: 200, border: '5px solid #fff', borderRadius: 16, overflow: 'hidden' }}><Art src={tileUrl(champion)} width={166} height={190} /></div>
                  <div style={{ display: 'flex', marginTop: 6, fontSize: 26, fontWeight: 700, whiteSpace: 'nowrap' }}>{championName(champion)}</div>
                  <div style={{ display: 'flex', fontSize: 23, fontWeight: 500, color: PINK }}>{count(games, 'game')}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', padding: '0 48px' }}>
        <Stats stats={stats} top={0} />
        {highlights.map(({ title, text }) => (
          <div key={title} style={{ display: 'flex', alignItems: 'baseline', marginTop: 18, fontSize: 29 }}>
            <div style={{ display: 'flex', width: 262, fontWeight: 700, color: YELLOW }}>{title}</div>
            <div style={{ display: 'flex', width: 740, fontSize: snug(text, 740, 29), fontWeight: 700 }}>{text}</div>
          </div>
        ))}
      </div>
    </Hood>,
    { height: 340 + cards + highlights.length * 54 },
  )
}
