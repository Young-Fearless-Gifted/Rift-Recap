/**
 * Renderer three: a real picture.
 *
 * Embeds and containers are laid out by Discord, which means proportional type
 * and no column alignment. This renderer owns every pixel — portraits, bars,
 * aligned numbers, the lot — and attaches a PNG instead. It is the only route
 * to something that looks like a stats site rather than a chat message.
 *
 * The cost is a font in memory and roughly a quarter-second a card, so it is
 * used where the look earns it: the weekly awards, and the squad report when a
 * server asks for it.
 *
 * Satori takes a React element tree. There is no JSX in this project, so the
 * tree is built from plain objects through `h` — same shape, no build step.
 */
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import satori from 'satori'
import { Resvg } from '@resvg/resvg-js'
import { championIconData, preloadPortraits } from './champions.ts'
import {
  INK,
  duration,
  plain,
  kda,
  kdaRatio,
  queueName,
  roleLabel,
  score as fmtScore,
  winLoss,
} from './tokens.ts'
import type { SquadReportView, WeeklyAwardsView } from '../embeds.ts'

const require = createRequire(import.meta.url)

/* ------------------------------------------------------------------ satori */

interface Node {
  readonly type: string
  readonly props: Record<string, unknown>
}

type Style = Record<string, string | number>

/** Element helper. Satori needs an explicit `display` on anything with children. */
function h(type: string, style: Style, children?: readonly Node[] | string): Node {
  return { type, props: { style: { display: 'flex', ...style }, children } }
}

const row = (style: Style, children: readonly Node[] | string): Node =>
  h('div', { flexDirection: 'row', alignItems: 'center', ...style }, children)

const col = (style: Style, children: readonly Node[] | string): Node =>
  h('div', { flexDirection: 'column', ...style }, children)

const span = (style: Style, content: string): Node => h('div', style, plain(content))

type Font = { name: string; data: Buffer; weight: 400 | 600 | 700; style: 'normal' }

let fonts: readonly Font[] | null = null

/**
 * Inter, loaded once and kept.
 *
 * Shipped as a dependency rather than committed to the repo, and read from
 * disk at first render — a production install has it, because it is a
 * dependency and not a devDependency.
 */
async function loadFonts(): Promise<readonly Font[]> {
  if (fonts) return fonts

  const file = (weight: number): string =>
    require.resolve(`@fontsource/inter/files/inter-latin-${weight}-normal.woff`)

  fonts = [
    { name: 'Inter', data: await readFile(file(400)), weight: 400, style: 'normal' },
    { name: 'Inter', data: await readFile(file(600)), weight: 600, style: 'normal' },
    { name: 'Inter', data: await readFile(file(700)), weight: 700, style: 'normal' },
  ]
  return fonts
}

/** Lay the tree out, then rasterise at 2× so it stays sharp on a retina screen. */
async function toPng(node: Node, width: number, height: number): Promise<Buffer> {
  const svg = await satori(node as unknown as Parameters<typeof satori>[0], {
    width,
    height,
    fonts: (await loadFonts()) as Parameters<typeof satori>[1]['fonts'],
  })

  return Buffer.from(
    new Resvg(svg, { fitTo: { mode: 'width', value: width * 2 } }).render().asPng(),
  )
}

/* ------------------------------------------------------------------ pieces */

const CARD_WIDTH = 920
const ROW_HEIGHT = 88

const PAD_X = 32
const PAD_Y = 28

/** The drawable width inside the card — what every `width: '100%'` resolves to. */
const CONTENT_WIDTH = CARD_WIDTH - PAD_X * 2

/**
 * The card: a full-bleed background with an inset content column.
 *
 * The inset is a margin on the inner column rather than padding on the outer
 * one. Satori sizes boxes content-box, so `width: 100%` *plus* padding made
 * the shell wider than the canvas and cropped the right-hand column of every
 * row off the edge. A fixed inner width cannot drift that way.
 */
const shell = (children: readonly Node[]): Node =>
  h(
    'div',
    {
      width: '100%',
      height: '100%',
      backgroundColor: INK.bg,
      fontFamily: 'Inter',
      color: INK.text,
    },
    [
      col(
        { width: `${CONTENT_WIDTH}px`, height: '100%', margin: `${PAD_Y}px ${PAD_X}px` },
        children,
      ),
    ],
  )

const rule = (): Node =>
  h('div', { width: '100%', height: '1px', backgroundColor: INK.line, margin: '18px 0' })

/** A 0–10 score as a drawn bar, so it reads at a glance before the number does. */
function bar(value: number, width = 132): Node {
  const filled = Math.max(0, Math.min(1, value / 10))
  return h(
    'div',
    {
      width: `${width}px`,
      height: '8px',
      backgroundColor: INK.line,
      borderRadius: '4px',
      overflow: 'hidden',
    },
    [
      h('div', {
        width: `${Math.round(width * filled)}px`,
        height: '8px',
        backgroundColor: value >= 7 ? INK.gold : INK.dim,
        borderRadius: '4px',
      }),
    ],
  )
}

async function portrait(champion: string, size: number): Promise<Node> {
  const data = await championIconData(champion)
  const frame: Style = {
    width: `${size}px`,
    height: `${size}px`,
    borderRadius: `${Math.round(size / 4)}px`,
    backgroundColor: INK.panel,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  }

  // No portrait is a missing picture, not a missing card: fall back to the
  // champion's initial rather than letting the render fail.
  if (!data) {
    return h('div', { ...frame, color: INK.faint, fontSize: Math.round(size / 2) }, [
      span({ fontWeight: 700 }, champion.slice(0, 1)),
    ])
  }

  return h('div', frame, [
    { type: 'img', props: { src: data, width: size, height: size, style: { display: 'flex' } } },
  ])
}

/* ------------------------------------------------------------ squad report */

/**
 * The squad report as a card.
 *
 * Result first and largest, then the team's line, then one row a player: who,
 * on what, and the numbers in fixed columns. Only the squad's own side is ever
 * drawn.
 */
export async function squadReportImage(view: SquadReportView): Promise<Buffer> {
  const members = [...view.members].sort((a, b) => b.score - a.score)
  await preloadPortraits(members.map((member) => member.champion))

  const height = 252 + ROW_HEIGHT * members.length
  const heading = view.heading ?? (view.isFullSquad ? 'FULL SQUAD' : 'SQUAD')
  const accent = view.win ? INK.win : INK.loss

  const objectives: Array<[string, number]> = [
    ['DRAGONS', view.dragons],
    ['BARONS', view.barons],
    ['HERALDS', view.heralds],
    ['TOWERS', view.towers],
  ]

  const header = row({ justifyContent: 'space-between', width: '100%' }, [
    col({ width: `${CONTENT_WIDTH - 200}px` }, [
      row({}, [
        span({ fontSize: 15, fontWeight: 700, color: accent, letterSpacing: '1px' }, view.win ? 'WIN' : 'LOSS'),
        span({ fontSize: 15, color: INK.faint, margin: '0 10px' }, '·'),
        span({ fontSize: 15, color: INK.dim }, `${queueName(view.queueId)} · ${duration(view.durationS)}`),
      ]),
      span({ fontSize: 38, fontWeight: 700, marginTop: '4px', letterSpacing: '-0.5px' }, heading.replace(/^[^\w]+\s*/u, '')),
    ]),
    col({ alignItems: 'flex-end' }, [
      span({ fontSize: 12, color: INK.faint, letterSpacing: '1.2px' }, 'TEAM'),
      span({ fontSize: 30, fontWeight: 700, marginTop: '2px' }, kda(view.teamKills, view.teamDeaths, view.teamAssists)),
    ]),
  ])

  const chips = row({ width: '100%', marginTop: '14px' }, [
    ...objectives
      .filter(([, count]) => count > 0)
      .map(([label, count]) =>
        row(
          {
            backgroundColor: INK.panel,
            borderRadius: '6px',
            padding: '6px 12px',
            marginRight: '8px',
          },
          [
            span({ fontSize: 15, fontWeight: 700 }, String(count)),
            span({ fontSize: 11, color: INK.dim, marginLeft: '6px', letterSpacing: '0.8px' }, label),
          ],
        ),
      ),
  ])

  const rows: Node[] = []
  for (const member of members) {
    const award = member.isMvp || member.badge === 'MVP' ? 'MVP' : member.badgeLabel ?? ''

    rows.push(
      row({ width: '100%', height: `${ROW_HEIGHT}px` }, [
        await portrait(member.champion, 56),
        col({ marginLeft: '16px', width: '236px' }, [
          row({}, [
            span({ fontSize: 20, fontWeight: 700 }, member.gameName),
            ...(award
              ? [span({ fontSize: 12, fontWeight: 700, color: INK.gold, marginLeft: '8px' }, award.toUpperCase())]
              : []),
          ]),
          span({ fontSize: 14, color: INK.dim, marginTop: '3px' }, `${member.champion}${roleLabel(member.role) ? ` · ${roleLabel(member.role)}` : ''}`),
        ]),
        col({ width: '126px' }, [
          span({ fontSize: 20, fontWeight: 600 }, kda(member.kills, member.deaths, member.assists)),
          span({ fontSize: 13, color: INK.dim, marginTop: '3px' }, `${kdaRatio(member.kills, member.deaths, member.assists)} KDA`),
        ]),
        col({ width: '118px' }, [
          span(
            { fontSize: 14, color: INK.dim },
            member.csPerMinute !== undefined ? `${member.csPerMinute.toFixed(1)} CS/m` : '-',
          ),
          span(
            { fontSize: 14, color: INK.dim, marginTop: '4px' },
            member.visionScore !== undefined ? `${member.visionScore} vision` : '',
          ),
        ]),
        col({ marginLeft: 'auto', width: '140px', alignItems: 'flex-end' }, [
          span({ fontSize: 22, fontWeight: 700 }, fmtScore(member.score)),
          h('div', { marginTop: '7px' }, [bar(member.score, 130)]),
        ]),
      ]),
    )
  }

  return toPng(
    shell([
      header,
      chips,
      rule(),
      ...rows,
      span({ fontSize: 12, color: INK.faint, marginTop: 'auto' }, 'Performance score for this game'),
    ]),
    CARD_WIDTH,
    height,
  )
}

/* ---------------------------------------------------------- weekly awards */

/** The Sunday awards as a card. Awards only — nothing here marks a last place. */
export async function weeklyAwardsImage(view: WeeklyAwardsView): Promise<Buffer> {
  const height = 190 + 76 * Math.max(1, view.rows.length)

  const rows: Node[] =
    view.rows.length === 0
      ? [span({ fontSize: 18, color: INK.dim }, 'A quiet week — no tracked games to hand out awards for.')]
      : view.rows.map((award, index) =>
          row({ width: '100%', height: '76px' }, [
            h(
              'div',
              {
                width: '44px',
                height: '44px',
                borderRadius: '22px',
                backgroundColor: INK.panel,
                border: `1px solid ${INK.line}`,
                alignItems: 'center',
                justifyContent: 'center',
              },
              [span({ fontSize: 18, fontWeight: 700, color: INK.gold }, String(index + 1))],
            ),
            col({ marginLeft: '18px', width: `${CONTENT_WIDTH - 420}px` }, [
              span({ fontSize: 13, color: INK.gold, fontWeight: 700, letterSpacing: '0.6px' }, award.label.toUpperCase()),
              span({ fontSize: 22, fontWeight: 700, marginTop: '3px' }, award.subject),
            ]),
            span({ fontSize: 19, color: INK.dim, marginLeft: 'auto' }, award.value),
          ]),
        )

  return toPng(
    shell([
      col({}, [
        span({ fontSize: 14, fontWeight: 700, color: INK.gold, letterSpacing: '1.4px' }, 'WEEKLY AWARDS'),
        span({ fontSize: 17, color: INK.dim, marginTop: '8px' }, view.casterLine),
      ]),
      rule(),
      ...rows,
      span({ fontSize: 12, color: INK.faint, marginTop: 'auto' }, 'Last 7 days · performance scores are per game'),
    ]),
    CARD_WIDTH,
    height,
  )
}

/** Exported for the preview script, which writes cards to disk. */
export const imageTokens = { CARD_WIDTH, ROW_HEIGHT, winLoss }
