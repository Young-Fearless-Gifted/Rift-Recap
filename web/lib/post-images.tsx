import type { ImageResponse } from 'next/og'
import type { NightPlayer, NightStack, SessionRecapView, SquadReportView } from '../../src/discord/embeds.ts'
import { duration, kda, list, ordinal, proudRecord, queueName } from '../../src/discord/render/tokens.ts'
import { AWARDS_TIME_ZONE, AWARD_LABELS, type WeeklyAwards, type WeeklyGoal } from '../../src/features/awardRules.ts'
import { championName, tileUrl } from './ddragon.ts'
import {
  Art, Bar, CRIMSON, Card, DISPLAY, Hand, Hood, INK, PINK, Says, Splash, Stats, WIDTH, YELLOW, fit, handRows, handWidth,
  picture, snug, svg, type CardProps,
} from './picture-parts.tsx'
import { GameTile } from './road-image.tsx'

const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`

const hundreds = (gold: number): string => (Math.round(gold / 100) * 100).toLocaleString('en-US')

const CHART = { width: 1012, height: 132 }

/** A side's gold lead over the game: dark while they were behind, yellow once they were in front. */
function LeadChart({ lead }: { lead: readonly number[] }) {
  const { width, height } = CHART
  const top = Math.max(1_800, ...lead) * 1.08
  const low = Math.min(-1_800, ...lead) * 1.08
  const x = (minute: number): number => (minute / Math.max(1, lead.length - 1)) * width
  const y = (gold: number): number => ((top - gold) / (top - low)) * height
  const zero = y(0)
  const line = lead.map((gold, minute) => `${x(minute).toFixed(1)},${y(gold).toFixed(1)}`).join(' ')
  const area = `0,${zero} ${line} ${width},${zero}`

  // How deep the hole was, written inside it, as near the bottom of it as the words fit.
  const deepest = Math.min(...lead)
  const hole = `${hundreds(-deepest)} behind`
  const wide = hole.length * 12
  const fits = (from: number): boolean =>
    lead.every((gold, minute) => x(minute) < from - 4 || x(minute) > from + wide + 4 || y(gold) - zero >= 32)
  const centre = x(lead.indexOf(deepest)) - wide / 2
  const at = Array.from({ length: Math.floor((width - wide) / 8) }, (_, n) => n * 8)
    .filter(fits)
    .sort((a, b) => Math.abs(a - centre) - Math.abs(b - centre))[0]

  return (
    <div style={{ display: 'flex', position: 'relative', width, height }}>
      <img
        src={svg(width, height, `<defs><clipPath id="a"><rect width="${width}" height="${zero}"/></clipPath><clipPath id="b"><rect y="${zero}" width="${width}" height="${height}"/></clipPath></defs>
          <polygon points="${area}" fill="${INK}" fill-opacity=".62" clip-path="url(#b)"/><polygon points="${area}" fill="${YELLOW}" clip-path="url(#a)"/>
          <line x2="${width}" y1="${zero}" y2="${zero}" stroke="#fff" stroke-width="3"/><polyline points="${line}" fill="none" stroke="#fff" stroke-width="5" stroke-linejoin="round"/>`)}
        width={width}
        height={height}
        alt=""
      />
      {at !== undefined && <div style={{ display: 'flex', position: 'absolute', left: at, top: zero + 2, fontSize: 25, fontWeight: 700, whiteSpace: 'nowrap' }}>{hole}</div>}
    </div>
  )
}

/** The report on a game friends played together. No scores, and nobody comes last. */
export function reportImage(view: SquadReportView): Promise<ImageResponse> {
  const { win, placement, members, lead, line } = view
  // Winning is the headline. When they did not, the headline is that they were there together.
  const big = !win ? view.heading : placement ? `${ordinal(placement).toUpperCase()} PLACE` : 'WIN'
  const small = [queueName(view.queueId), win ? null : 'Loss', duration(view.durationS)].filter(Boolean).join(' · ')
  const left = big === 'WIN' ? 324 : 400
  const width = handWidth(members.length)
  const stats = [
    { value: String(view.teamKills), label: view.teamKills === 1 ? 'kill' : 'kills', of: view.teamKills },
    { value: String(view.dragons), label: view.dragons === 1 ? 'dragon' : 'dragons', of: view.dragons },
    { value: String(view.barons), label: view.barons === 1 ? 'Baron' : 'Barons', of: view.barons },
    { value: String(view.towers), label: view.towers === 1 ? 'tower' : 'towers', of: view.towers },
  ].filter((stat) => stat.of > 0)
  const ahead = lead?.at(-1) ?? 0

  return picture(
    <Hood at={366}>
      <div style={{ display: 'flex', alignItems: 'center', height: 196, padding: '14px 26px 0 48px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', width: left }}>
          <div style={{ display: 'flex', fontSize: 29, fontWeight: 700, color: PINK, whiteSpace: 'nowrap' }}>{small}</div>
          <div style={{ display: 'flex', fontFamily: DISPLAY, fontSize: fit(big, left - 34, 104), lineHeight: 1.12, whiteSpace: 'nowrap', color: win ? YELLOW : '#fff' }}>{big}</div>
        </div>
        {line && <Says line={line} width={1026 - left} />}
      </div>
      <Hand
        height={452}
        cards={members.map((member) => ({
          champion: member.champion, frame: member.frame, name: member.gameName, width, art: Math.round(222 + (width - 196) * 0.12),
          line: kda(member.kills, member.deaths, member.assists), sub: member.line ?? championName(member.champion),
          ribbon: member.honor && { text: member.honor.label.toUpperCase(), color: member.honor.color },
        }))}
      />
      {lead
        ? (
          <div style={{ display: 'flex', flexDirection: 'column', margin: '2px 44px 0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 25, fontWeight: 700, marginBottom: 2 }}>
              <div style={{ display: 'flex' }}>Gold lead</div>
              {ahead > 0 && <div style={{ display: 'flex' }}>{`${hundreds(ahead)} ahead at the end`}</div>}
            </div>
            <LeadChart lead={lead} />
          </div>
        )
        : <div style={{ display: 'flex', flexDirection: 'column', width: stats.length * 230, margin: '0 auto' }}><Stats stats={stats} top={26} /></div>}
    </Hood>,
    { height: 836 },
  )
}

const night = (at: Date): string => {
  const [weekday, hour] = [
    at.toLocaleDateString('en-US', { weekday: 'long', timeZone: AWARDS_TIME_ZONE }),
    Number(at.toLocaleString('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: AWARDS_TIME_ZONE })),
  ]
  // A game after midnight still belongs to the night before, to anyone who was up for it.
  if (hour < 6) return `${new Date(at.getTime() - 6 * 3_600_000).toLocaleDateString('en-US', { weekday: 'long', timeZone: AWARDS_TIME_ZONE })} night`
  return `${weekday} ${hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'night'}`
}

const Goal = ({ wins, target }: WeeklyGoal) => (
  <div style={{ display: 'flex', flexDirection: 'column', margin: '20px 48px 0' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 26, fontWeight: 700 }}>
      <div style={{ display: 'flex' }}>{wins >= target ? 'Weekly goal done' : 'Weekly goal: win together'}</div>
      <div style={{ display: 'flex' }}>{`${wins}/${target}`}</div>
    </div>
    <Bar have={wins} need={target} />
  </div>
)

const STACKS_SHOWN = 4

/** Each group that queued up together, and how it went for them. */
const Stacks = ({ stacks }: { stacks: readonly NightStack[] }) => (
  <div style={{ display: 'flex', flexDirection: 'column', margin: '6px 48px 0' }}>
    {stacks.slice(0, STACKS_SHOWN).map((stack) => {
      const names = list(stack.names)
      // Five long names go on two lines rather than get too small to read.
      const size = Math.max(25, snug(names, 460, 30))
      const played = `${count(stack.games, 'game')} · ${[...new Set(stack.queueIds.map(queueName))].slice(0, 2).join(', ')}`
      return (
        <div key={names} style={{ display: 'flex', alignItems: 'center', height: 58, borderTop: '3px solid rgba(255,255,255,.22)' }}>
          <div style={{ display: 'flex', width: 480, paddingRight: 20, fontSize: size, lineHeight: 1.05, fontWeight: 700 }}>{names}</div>
          <div style={{ display: 'flex', width: 390, fontSize: snug(played, 380, 25), fontWeight: 500, color: PINK, whiteSpace: 'nowrap' }}>{played}</div>
          <div style={{ display: 'flex', flex: 1, justifyContent: 'flex-end', fontFamily: DISPLAY, fontSize: 34, whiteSpace: 'nowrap' }}>{proudRecord(stack.wins, stack.games - stack.wins) ?? ''}</div>
        </div>
      )
    })}
  </div>
)

const nightCard = (player: NightPlayer, width: number, art: number): Omit<CardProps, 'tilt'> => ({
  champion: player.best.champion, frame: player.frame, name: player.gameName, width, art,
  line: kda(player.best.kills, player.best.deaths, player.best.assists), sub: player.line ?? championName(player.best.champion),
  ribbon: player.isCarry
    ? { text: 'CARRY OF THE NIGHT', color: YELLOW }
    : player.honor && { text: player.honor.label.toUpperCase(), color: player.honor.color },
})

/** Everyone on the picture fits in two rows of four. */
const FACES = 8

/** A whole night: everyone who played, and every stack that did. */
export async function recapImage(view: SessionRecapView): Promise<ImageResponse | null> {
  const { players, stacks, story, goal } = view
  if (players.length === 0) return null
  // Someone they only typed games in with still makes it a night together.
  if (view.friends === 1) return soloNight(view, players[0]!)

  const record = proudRecord(view.wins, view.games - view.wins)
  const [big, below] = record
    ? [record, `${count(view.games, 'game')}, ${count(view.friends, 'friend')}`]
    : [count(view.games, 'game'), count(view.friends, 'friend')]

  const rows = handRows(players.slice(0, FACES))
  const width = rows.length > 1 ? 220 : handWidth(rows[0]!.length)
  const art = rows.length > 1 ? 170 : Math.round(212 + (width - 196) * 0.12)
  const rowHeight = rows.length > 1 ? 356 : 440
  const height = 214 + rows.length * rowHeight + Math.min(STACKS_SHOWN, stacks.length) * 58 + (goal ? 86 : 0) + 24

  return picture(
    <Hood at={214 + (rows.length * rowHeight) / 2}>
      <div style={{ display: 'flex', alignItems: 'center', height: 206, padding: '10px 26px 0 48px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', width: 392 }}>
          <div style={{ display: 'flex', fontSize: 29, fontWeight: 700, color: PINK }}>{night(view.startedAt)}</div>
          <div style={{ display: 'flex', fontFamily: DISPLAY, fontSize: fit(big, 370, 96), lineHeight: 1.12, whiteSpace: 'nowrap' }}>{big}</div>
          <div style={{ display: 'flex', fontSize: 31, fontWeight: 700, color: YELLOW }}>{below}</div>
        </div>
        {story && <Says line={story} width={634} />}
      </div>
      {rows.map((row, r) => <Hand key={r} height={rowHeight} lean={2.2} fall={11} cards={row.map((player) => nightCard(player, width, art))} />)}
      {stacks.length > 0 && <Stacks stacks={stacks} />}
      {goal && <Goal {...goal} />}
    </Hood>,
    { height },
  )
}

/** Most nights only one of them is on. Then it is their night: the best game, and all of them in order. */
function soloNight(view: SessionRecapView, player: NightPlayer): Promise<ImageResponse> {
  const record = proudRecord(view.wins, view.games - view.wins)
  const played = player.champions.length > 3 ? `${player.champions.length} champions` : list(player.champions.map(championName))
  const games = view.log.slice(-8)
  const perRow = games.length <= 4 ? 4 : Math.ceil(games.length / 2)
  const width = Math.floor((560 - (perRow - 1) * 10) / perRow)
  const rows = Math.ceil(games.length / perRow)
  const tile = rows > 1 ? 128 : 150
  const height = Math.max(700, 290 + rows * (tile + 10) + (view.story ? 196 : 0) + 40)
  return picture(
    <div style={{ display: 'flex', width: '100%', height: '100%', color: '#fff', fontFamily: 'Barlow', background: CRIMSON }}>
      <div style={{ display: 'flex', width: 456, height: '100%', alignItems: 'center', justifyContent: 'center', background: INK }}>
        <Card {...nightCard(player, 372, 380)} tilt={-2.5} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', width: WIDTH - 456, padding: '0 42px' }}>
        <div style={{ display: 'flex', fontSize: 30, fontWeight: 700, color: PINK }}>{night(view.startedAt)}</div>
        <div style={{ display: 'flex', fontFamily: DISPLAY, fontSize: fit(record ?? count(view.games, 'game'), 560, 112), lineHeight: 1.18, whiteSpace: 'nowrap' }}>{record ?? count(view.games, 'game')}</div>
        <div style={{ display: 'flex', fontSize: 34, fontWeight: 700, color: YELLOW }}>{`${record ? `${count(view.games, 'game')} on ` : 'on '}${played}`}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 26, width: 562 }}>
          {games.map((game, n) => <GameTile key={n} game={game} width={width} height={tile} />)}
        </div>
        {view.story && <div style={{ display: 'flex', marginTop: 24 }}><Says line={view.story} width={562} /></div>}
      </div>
    </div>,
    { height },
  )
}

const day = (at: Date): string => at.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: AWARDS_TIME_ZONE })

/** The widths that fill a row, by how many awards are in it. */
const ROWS = [[], [1020], [503, 503], [503, 244, 244], [244, 244, 244, 244]]

/** The Sunday awards: one each, on the champion it was won with. The first ones get the most room. */
export async function awardsImage(week: WeeklyAwards): Promise<ImageResponse | null> {
  const { awards, since, until, goal } = week
  if (awards.length === 0) return null

  // Rows come out as even as they can be, with the fuller ones last and the wide tile changing sides.
  const rows = Math.ceil((awards.length + 1) / 4)
  const widths = Array.from({ length: rows }, (_, r) => Math.floor((awards.length + r) / rows))
    .flatMap((size, r) => (r % 2 === 0 ? ROWS[size]! : [...ROWS[size]!].reverse()))
  const tall = awards.length === 1 ? 400 : 248
  const height = 134 + rows * (tall + 14) + (goal ? 92 : 16)

  return picture(
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', color: '#fff', fontFamily: 'Barlow', background: CRIMSON }}>
      <div style={{ display: 'flex', alignItems: 'baseline', height: 112, padding: '22px 40px 0' }}>
        <div style={{ display: 'flex', fontFamily: DISPLAY, fontSize: 52 }}>The week’s awards</div>
        <div style={{ display: 'flex', marginLeft: 22, fontSize: 31, fontWeight: 700, color: PINK }}>{`${day(since)} to ${day(until)}`}</div>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, width: 1020, margin: '8px 40px 0' }}>
        {awards.map((award, n) => {
          const width = widths[n]!
          const wide = width > 244
          return (
            <div key={award.key} style={{ display: 'flex', position: 'relative', width, height: tall, border: `5px solid ${INK}`, borderRadius: 18, overflow: 'hidden', background: INK }}>
              {award.champion && (wide && !award.partner
                ? <Splash champion={award.champion} width={width - 10} height={tall - 10} />
                : [award.champion, award.partner].filter((half) => half !== undefined).map((half, n, halves) => (
                    <Art key={n} src={tileUrl(half)} width={(width - 10) / halves.length} height={tall - 10} />
                  )))}
              <div style={{ display: 'flex', flexDirection: 'column', position: 'absolute', left: 0, bottom: 0, width: width - 10, padding: '62px 14px 10px', background: 'linear-gradient(rgba(0,0,0,0), rgba(0,0,0,.9) 46%)' }}>
                <div style={{ display: 'flex', fontSize: snug(AWARD_LABELS[award.key], width - 40, 24), fontWeight: 700, color: YELLOW, whiteSpace: 'nowrap' }}>{AWARD_LABELS[award.key]}</div>
                <div style={{ display: 'flex', fontFamily: DISPLAY, fontSize: fit(award.subject, width - 42, wide ? 44 : 30), lineHeight: 1.2, whiteSpace: 'nowrap' }}>{award.subject}</div>
                <div style={{ display: 'flex', fontSize: Math.max(18, snug(award.value, width - 40, 24)), lineHeight: 1.2, fontWeight: 500 }}>{award.value}</div>
              </div>
            </div>
          )
        })}
      </div>
      {goal && <Goal {...goal} />}
    </div>,
    { height },
  )
}
