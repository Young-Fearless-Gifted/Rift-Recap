import type { ImageResponse } from 'next/og'
import { duration, kda, proudRecord, queueName, roleLabel, score } from '../../src/discord/render/tokens.ts'
import type { StackView } from '../../src/discord/embeds.ts'
import { CAREER_RECORDS, formatRecordValue, type RecordKey } from '../../src/features/alertRules.ts'
import { AWARDS_TIME_ZONE } from '../../src/features/awardRules.ts'
import type { DuoCard } from '../../src/features/duo.ts'
import { lineupHeading } from '../../src/features/duoRules.ts'
import type { LastGame } from '../../src/features/lastGame.ts'
import { MOMENTS } from '../../src/features/momentRules.ts'
import type { RecordHolder } from '../../src/features/records.ts'
import type { SessionRecapData } from '../../src/sessions/recap.ts'
import { championName, loadingUrl, splashUrl } from './ddragon.ts'
import { BLUE, CRIMSON, Card, DISPLAY, Headline, INK, Split, Stats, YELLOW, fit, picture } from './picture-parts.tsx'

const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`
const DIGITS = '0123456789%/–.,:·+×'

/** `/rate`: their last game, what they did best in it, and the card it earned or the next quest. */
export function rateImage(game: LastGame): Promise<ImageResponse> {
  const role = roleLabel(game.role)
  const champion = `${championName(game.champion)}${role ? ` · ${role}` : ''}`
  const above = `Last game · ${queueName(game.queueId)}`
  const below = `${game.win ? 'Win' : 'Loss'} · ${duration(game.durationS)}`
  const stats = [{ value: score(game.score), label: 'score' }, ...game.standouts]
  const { card, quest } = game
  const [pill, note, color] = card
    ? ['+1 card', `${MOMENTS[card.kind].title}, No. ${card.number}`, YELLOW]
    : ['Quest', quest ? `${quest.label} · ${quest.have}/${quest.need}` : '', BLUE]
  const ribbon = card
    ? { text: MOMENTS[card.kind].title.toUpperCase(), color: MOMENTS[card.kind].color }
    : game.isMvp ? { text: 'MVP', color: YELLOW } : null

  return picture(
    <Split left={473} cards={<Card champion={game.champion} name={game.gameName} sub={champion} ribbon={ribbon} width={372} art={400} tilt={-2.5} />}>
      <Headline above={above} big={kda(game.kills, game.deaths, game.assists)} below={below} room={540} />
      <Stats stats={stats} />
      {note && (
        <div style={{ display: 'flex', alignItems: 'center', marginTop: 30, fontSize: 29, fontWeight: 700 }}>
          <div style={{ display: 'flex', marginRight: 14, padding: '3px 14px 5px', color: INK, background: color, border: `4px solid ${INK}`, borderRadius: 12, whiteSpace: 'nowrap' }}>{pill}</div>
          <div style={{ display: 'flex' }}>{note}</div>
        </div>
      )}
    </Split>,
    { letters: [game.gameName, champion, above, below, pill, note, ribbon?.text, DIGITS, ...stats.flatMap(({ value, label }) => [value, label])].join('') },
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
              <Card key={name} champion={players[n]!.champion} name={name} kda={players[n]!.kda} sub={championName(players[n]!.champion)} width={276} art={300} tilt={n === 0 ? -6 : 5} drop={n === 0 ? 0 : 44} overlap={n === 0 ? 0 : 34} />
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
    { letters: [...names, ...picks, ...players.map((player) => championName(player.champion)), caption, above, big, below, DIGITS, ...(favourite || [])].join('') },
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
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', color: '#fff', fontFamily: 'Barlow', background: `linear-gradient(180deg, ${INK} 45%, ${CRIMSON} 45%)` }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: 136, padding: '20px 48px 0' }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: 30, fontWeight: 700, color: '#f3cdd3' }}>{heading}</div>
          <div style={{ display: 'flex', fontFamily: DISPLAY, fontSize: 46 }}>{title}</div>
        </div>
        {record && <div style={{ display: 'flex', fontFamily: DISPLAY, fontSize: record.includes('–') ? 80 : 56, whiteSpace: 'nowrap' }}>{record}</div>}
      </div>
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-start', gap: 10, height: 484, paddingTop: 20 }}>
        {game.players.map((player, n) => (
          <Card key={player.gameName} champion={player.champion} name={player.gameName} kda={player.kda} sub={roles[n]} ribbon={player.isMvp ? { text: 'MVP', color: YELLOW } : null} width={196} art={252} tilt={(n - 2) * 2.5} drop={Math.abs(n - 2) * 13} />
        ))}
      </div>
      {done && <div style={{ display: 'flex', justifyContent: 'center', fontSize: 29, fontWeight: 700 }}>{footer}</div>}
    </div>,
    { letters: [heading, title, record, footer, DIGITS, 'MVP', ...roles, ...game.players.map((player) => player.gameName)].join('') },
  )
}

/** What each record counts, short enough for a tile. The first one gets the wide tile. */
const TILES: readonly (readonly [RecordKey, string])[] = [
  ['MOST_KILLS', 'kills'],
  ['MOST_DAMAGE', 'damage'],
  ['HIGHEST_SCORE', 'score'],
  ['MOST_ASSISTS', 'assists'],
  ['HIGHEST_VISION', 'vision'],
  ['BEST_CS_PER_MIN', 'CS a minute'],
  ['MOST_OBJECTIVES', 'objectives'],
]
const TOTALS: Partial<Record<RecordKey, string>> = {
  MOST_GAMES: 'games', MOST_MVPS: 'MVPs', LONGEST_WIN_STREAK: 'wins in a row',
}

/** `/records`: every record on the champion it was set on. Null before there are any. */
export async function recordsImage(held: readonly RecordHolder[]): Promise<ImageResponse | null> {
  const record = (key: RecordKey) => held.find((holder) => holder.key === key)
  const tiles = TILES.flatMap(([key, label]) => {
    const holder = record(key)
    return holder ? [{ ...holder, label, text: formatRecordValue(key, holder.value) }] : []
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
                ? <img src={splashUrl(tile.champion)} width={493} height={291} alt="" style={{ position: 'absolute', top: -14, left: 0 }} />
                : <img src={loadingUrl(tile.champion)} width={234} height={425} alt="" style={{ position: 'absolute', top: -38, left: 0 }} />)}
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
    { letters: ['Records to beat', DIGITS, ...tiles.flatMap((tile) => [tile.text, tile.label, tile.gameName]), ...totals.map((total) => total.note)].join('') },
  )
}

const CARDS_SHOWN = 4

/** The session recap: the Carry of the Night, how the night went, and the cards it earned. */
export async function recapImage({ carry, carryGame, cards, games, wins, stats, startedAt }: SessionRecapData): Promise<ImageResponse | null> {
  if (!carry || !carryGame) return null

  const day = startedAt.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: AWARDS_TIME_ZONE })
  const record = proudRecord(wins, games - wins)
  const friends = count(stats.length, 'friend')
  const [big, below] = record ? [record, `${count(games, 'game')}, ${friends}`] : [count(games, 'game'), friends]
  const sub = `${kda(carryGame.kills, carryGame.deaths, carryGame.assists)} on ${championName(carryGame.champion)}`
  const [shown, more] = [cards.slice(0, CARDS_SHOWN), cards.length - CARDS_SHOWN]
  const heading = more > 0 ? `${cards.length} cards earned` : 'Cards earned'
  // A night with no cards still belongs to whoever carried it.
  const numbers = [
    { value: score(carry.avgScore), label: 'average score' },
    ...(carry.mvps > 0 ? [{ value: String(carry.mvps), label: carry.mvps === 1 ? 'MVP' : 'MVPs' }] : []),
  ]

  return picture(
    <Split left={473} cards={<Card champion={carryGame.champion} name={carry.gameName} sub={sub} ribbon={{ text: 'CARRY OF THE NIGHT', color: YELLOW }} width={372} art={390} tilt={-2.5} />}>
      <Headline above={day} big={big} below={below} room={540} />
      {shown.length === 0 && <Stats stats={numbers} />}
      {shown.length > 0 && <div style={{ display: 'flex', marginTop: 34, fontSize: 31, fontWeight: 700 }}>{heading}</div>}
      {shown.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: 12 }}>
          {shown.map((card) => {
            const { title, color } = MOMENTS[card.kind]
            return (
              <div key={card.number} style={{ display: 'flex', flexDirection: 'column', width: 264, padding: '11px 14px 13px', color: INK, background: color, border: `4px solid ${INK}`, borderRadius: 16 }}>
                <div style={{ display: 'flex', fontFamily: DISPLAY, fontSize: fit(title, 226, 27), whiteSpace: 'nowrap' }}>{title}</div>
                <div style={{ display: 'flex', marginTop: 4, fontSize: card.gameName.length > 11 ? 19 : 22, fontWeight: 700, whiteSpace: 'nowrap' }}>{`${card.gameName} · No. ${card.number}`}</div>
              </div>
            )
          })}
        </div>
      )}
    </Split>,
    { letters: [day, big, below, carry.gameName, sub, 'CARRY OF THE NIGHT No.', heading, DIGITS, ...numbers.map(({ label }) => label), ...shown.flatMap((card) => [MOMENTS[card.kind].title, card.gameName])].join('') },
  )
}
