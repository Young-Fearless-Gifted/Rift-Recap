/**
 * Shared design tokens and formatting. Pure — no Discord, no database, no
 * environment — so every renderer and every test can import it.
 *
 * The three renderers (embed, container, image) must agree on colour, wording
 * and number formatting, or the same game looks like two different games
 * depending on which surface posted it. Everything visual lives here.
 */

/* ------------------------------------------------------------------ colour */

export const COLORS = {
  win: 0x3fb950,
  loss: 0x8b949e,
  gold: 0xd4a72c,
  record: 0xa371f7,
  milestone: 0x2f81f7,
  neutral: 0x6e7681,
  /** Alert accents, so the channel says which kind it is before it is read. */
  pentakill: 0xf85149,
  rankUp: 0xd4a72c,
} as const

export const resultColor = (win: boolean): number => (win ? COLORS.win : COLORS.loss)

/** Hex strings for the image renderer, which paints rather than tints. */
export const INK = {
  bg: '#0d1117',
  panel: '#161b22',
  line: '#30363d',
  text: '#e6edf3',
  dim: '#8b949e',
  faint: '#6e7681',
  win: '#3fb950',
  loss: '#8b949e',
  gold: '#d4a72c',
} as const

/** A recorded contribution suited to the player's role. */
export function gameContribution(game: {
  readonly role: string | null
  readonly kills: number
  readonly assists: number
  readonly visionScore: number
  readonly objectiveTakedowns: number
}): string | null {
  if (game.role === 'UTILITY' && game.visionScore > 0) return `${game.visionScore} vision score`
  if (game.role === 'JUNGLE' && game.objectiveTakedowns > 0) {
    return `${game.objectiveTakedowns} objective takedown${game.objectiveTakedowns === 1 ? '' : 's'}`
  }
  if (game.assists >= game.kills && game.assists > 0) return `${game.assists} assist${game.assists === 1 ? '' : 's'}`
  if (game.kills > 0) return `${game.kills} kill${game.kills === 1 ? '' : 's'}`
  return game.visionScore > 0 ? `${game.visionScore} vision score` : null
}

export function discordTime(date: Date, style: 'd' | 'f' | 't' | 'R'): string {
  return `<t:${Math.floor(date.getTime() / 1000)}:${style}>`
}

/* ------------------------------------------------------------- number work */

export const pct = (value: number): string => `${Math.round(value * 100)}%`

export const duration = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

export const kda = (kills: number, deaths: number, assists: number): string =>
  `${kills}/${deaths}/${assists}`

/**
 * Kills and assists per death — the ratio u.gg leads each row with.
 *
 * A deathless game has no ratio, mathematically; "Perfect" is what every stats
 * site shows instead of a division by zero.
 */
export const kdaRatio = (kills: number, deaths: number, assists: number): string =>
  deaths === 0 ? 'Perfect' : ((kills + assists) / deaths).toFixed(2)

export const score = (value: number): string => value.toFixed(1)

/** "3W 2L" — a record, never a placement. */
export const winLoss = (wins: number, losses: number): string => `${wins}W ${losses}L`

export const winRate = (wins: number, losses: number): string =>
  wins + losses === 0 ? '—' : `${Math.round((wins / (wins + losses)) * 100)}%`

/* ---------------------------------------------------------------- the bar */

const BAR_FULL = '█'
const BAR_EMPTY = '░'

/**
 * A 0–10 performance score as a short bar.
 *
 * Deliberately coarse: ten cells would invite reading it as a percentage, and
 * the score is not that precise. Five cells say "about this good" and stop.
 */
export function scoreBar(value: number, cells = 5): string {
  const filled = Math.max(0, Math.min(cells, Math.round((value / 10) * cells)))
  return BAR_FULL.repeat(filled) + BAR_EMPTY.repeat(cells - filled)
}

/* ------------------------------------------------- monospace table helpers */

/**
 * Pad to a visible width. Discord renders code blocks in a monospace font, so
 * this is the only place in Discord where columns actually line up.
 */
export const padRight = (text: string, width: number): string =>
  text.length >= width ? text.slice(0, width) : text + ' '.repeat(width - text.length)

export const padLeft = (text: string, width: number): string =>
  text.length >= width ? text.slice(0, width) : ' '.repeat(width - text.length) + text

/** Wrap rows in a fenced block so the padding above survives Discord. */
export const codeBlock = (lines: readonly string[]): string =>
  ['```', ...lines, '```'].join('\n')

/* -------------------------------------------------------------- the queues */

export const QUEUE_NAMES: Record<number, string> = {
  420: 'Ranked Solo/Duo',
  440: 'Ranked Flex',
  710: 'Ranked 5s',
}

export const queueName = (queueId: number): string =>
  QUEUE_NAMES[queueId] ?? `Queue ${queueId}`

/* ---------------------------------------------------- champions and glyphs */

/**
 * Riot's `championName` is the Data Dragon key for all but a few champions.
 * Only the exceptions belong here; everything else passes through untouched,
 * so a champion released tomorrow needs no code change.
 */
const KEY_ALIASES: Record<string, string> = {
  FiddleSticks: 'Fiddlesticks',
  Wukong: 'MonkeyKing',
}

/**
 * What the role is called on a card.
 *
 * Riot's wire value for the bot-lane support is UTILITY, and that is what
 * the database stores — Riot's vocabulary stays Riot's. Nobody calls it that
 * out loud, so nothing rendered to a person does either.
 */
export const ROLE_LABELS: Record<string, string> = {
  TOP: 'Top',
  JUNGLE: 'Jungle',
  MIDDLE: 'Mid',
  BOTTOM: 'Bot',
  UTILITY: 'Support',
}

/** "Dec 4" — a date a person reads, not a timestamp. */
export const monthDay = (date: Date): string =>
  date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

export const roleLabel = (role: string | null | undefined): string | null =>
  role ? (ROLE_LABELS[role] ?? role) : null

export const championKey = (championName: string): string =>
  KEY_ALIASES[championName] ?? championName

/** Data Dragon portrait URL for a patch already in hand. */
export const championIconUrlAt = (version: string, championName: string): string =>
  `https://ddragon.leagueoflegends.com/cdn/${version}/img/champion/${championKey(championName)}.png`

/**
 * Text the card font can actually draw.
 *
 * Satori renders a glyph the font lacks as a visible "NO GLYPH" box, so an
 * emoji in a badge label turns into a black rectangle on the card. Embeds and
 * containers keep their emoji — only the painted surface is stripped, and
 * arrows become ASCII rather than vanishing.
 */
export function plain(text: string): string {
  return text
    .replace(/[\u2190-\u21FF]/gu, '->')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE00}-\u{FE0F}]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}
