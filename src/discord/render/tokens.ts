/**
 * Shared design tokens and formatting. Pure — no Discord, no database, no
 * environment — so every renderer and every test can import it.
 *
 * The two renderers (embed, container) must agree on colour, wording and
 * number formatting, or the same game looks like two different games
 * depending on which surface posted it. Everything visual lives here.
 */

import type { SquadLeaderStat } from '../../features/duoRules.ts'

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

/**
 * "11–9", or only the wins when there are fewer of them than losses. Set in big
 * type, a losing record reads as a callout. Null with no win to show.
 */
export const proudRecord = (wins: number, losses: number): string | null =>
  wins === 0 ? null : wins >= losses ? `${wins}–${losses}` : `${wins} win${wins === 1 ? '' : 's'}`

/**
 * A performance score worth printing, or null. Half of all games score under
 * five, and nobody wants a 3.4 next to their name in a channel.
 */
export const proudScore = (value: number): string | null => (value >= 5 ? score(value) : null)

export const winRate = (wins: number, losses: number): string =>
  wins + losses === 0 ? '—' : `${Math.round((wins / (wins + losses)) * 100)}%`

const ORDINALS = new Intl.PluralRules('en', { type: 'ordinal' })
const ORDINAL_ENDINGS: Partial<Record<Intl.LDMLPluralRule, string>> = { one: 'st', two: 'nd', few: 'rd' }
export const ordinal = (n: number): string => `${n}${ORDINAL_ENDINGS[ORDINALS.select(n)] ?? 'th'}`

/** "a, b and c" */
export const list = (items: readonly string[]): string =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`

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

/* ------------------------------------------------------ weekly stat leaders */

export const SQUAD_LEADER_LABELS: Record<SquadLeaderStat, string> = {
  mvps: 'Most MVPs',
  damageShare: 'Biggest Damage Share',
  visionScore: 'Highest Vision Score',
  csPerMinute: 'Best CS/min',
  assists: 'Most Assists',
}

export function squadLeaderValue(stat: SquadLeaderStat, value: number): string {
  switch (stat) {
    case 'mvps':
      return `${value} MVP${value === 1 ? '' : 's'}`
    case 'csPerMinute':
      return `${value.toFixed(1)} CS/min`
    case 'damageShare':
      return `${pct(value)} of team damage`
    case 'visionScore':
      return `${value} vision`
    case 'assists':
      return `${value} assist${value === 1 ? '' : 's'}`
  }
}

/* -------------------------------------------------------------- the queues */

export const QUEUE_NAMES: Record<number, string> = {
  400: 'Normal Draft',
  420: 'Ranked Solo/Duo',
  430: 'Blind Pick',
  440: 'Ranked Flex',
  450: 'ARAM',
  480: 'Swiftplay',
  490: 'Quickplay',
  700: 'Clash',
  710: 'Ranked 5s',
  720: 'ARAM Clash',
  900: 'ARURF',
  1010: 'ARURF',
  1020: 'One for All',
  1300: 'Nexus Blitz',
  1400: 'Ultimate Spellbook',
  1700: 'Arena',
  1710: 'Arena',
  1740: 'Arena',
  1900: 'URF',
  2300: 'Brawl',
  2400: 'ARAM: Mayhem',
}

/** Riot adds a mode every few months, and a number means nothing to anyone. */
export const queueName = (queueId: number): string => QUEUE_NAMES[queueId] ?? 'Special mode'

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
export const monthDay = (date: Date, timeZone?: string): string =>
  date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone })

export const roleLabel = (role: string | null | undefined): string | null =>
  role ? (ROLE_LABELS[role] ?? role) : null

export const championKey = (championName: string): string =>
  KEY_ALIASES[championName] ?? championName

/** Data Dragon portrait URL for a patch already in hand. */
export const championIconUrlAt = (version: string, championName: string): string =>
  `https://ddragon.leagueoflegends.com/cdn/${version}/img/champion/${championKey(championName)}.png`

/* ------------------------------------------------------------------- links */

/**
 * The player's OP.GG page. A profile, not one game: it is the address format
 * OP.GG keeps stable, and the game sits at the top of the history.
 */
export const opggProfileUrl = (gameName: string, tagLine: string): string =>
  `https://op.gg/lol/summoners/na/${encodeURIComponent(`${gameName}-${tagLine}`)}`

/** A channel, or one message in it. Opens in the Discord app. */
export const discordUrl = (guildId: string, channelId: string, messageId?: string): string =>
  ['https://discord.com/channels', guildId, channelId, messageId].filter(Boolean).join('/')

/** The parts of a server's web page a card can open at. They are its element ids. */
export type BoardSection = 'cards' | 'binder' | 'records' | 'week' | 'duos' | 'games'

/** One player's card on that page. The bot links to it and the page answers to it. */
export const playerAnchor = (gameName: string, tagLine: string): string =>
  `card-${gameName}-${tagLine}`.toLowerCase().replace(/\s+/g, '-')

/** The picture of one moment card, drawn by the site. It does not give the private page away. */
export const momentPictureUrl = (base: string, id: string): string => new URL(`/card/${id}`, base).toString()

/** What the site draws a picture of: command replies, and what the bot posts by itself. */
export type PictureKind =
  | 'profile' | 'road' | 'donnie' | 'rate' | 'duo' | 'stack' | 'records' | 'wrapped'
  | 'report' | 'recap' | 'rankup' | 'awards'

/**
 * Where a picture is drawn. The address holds the page's private link,
 * so only the bot ever reads it: the picture goes to Discord as a file.
 */
export const pictureUrl = (
  page: { readonly base: string; readonly webToken: string },
  kind: PictureKind,
  ...ids: readonly string[]
): string => new URL(['/s', page.webToken, kind, ...ids.map(encodeURIComponent)].join('/'), page.base).toString()

/** A server's private page, opened at one part of it. */
export function boardPageUrl(base: string, webToken: string, anchor?: string): string {
  const url = new URL(`/s/${webToken}`, base)
  if (anchor) url.hash = anchor
  return url.toString()
}

/* ------------------------------------------------------------------- legal */

/**
 * Riot's required notice, word for word. Their policy asks for it somewhere
 * players will see it: `/link` shows it when they opt in, and every web page
 * carries it in the footer.
 */
export const RIOT_DISCLAIMER =
  "Rift Recap isn't endorsed by Riot Games and doesn't reflect the views or opinions of " +
  'Riot Games or anyone officially involved in producing or managing Riot Games properties. ' +
  'Riot Games, and all associated properties are trademarks or registered trademarks of ' +
  'Riot Games, Inc.'

/** The names that splitting Riot's key at its capitals does not get right. */
const CHAMPION_NAMES: Record<string, string> = {
  Belveth: 'Bel’Veth',
  Chogath: 'Cho’Gath',
  DrMundo: 'Dr. Mundo',
  JarvanIV: 'Jarvan IV',
  Kaisa: 'Kai’Sa',
  Khazix: 'Kha’Zix',
  KogMaw: 'Kog’Maw',
  KSante: 'K’Sante',
  Leblanc: 'LeBlanc',
  MonkeyKing: 'Wukong',
  Nunu: 'Nunu & Willump',
  RekSai: 'Rek’Sai',
  Renata: 'Renata Glasc',
  Velkoz: 'Vel’Koz',
}

/**
 * What a champion is called. Match data has Riot's key, "LeeSin" or
 * "MonkeyKing", and 20 of the 173 are not how anyone writes the name.
 */
export const championName = (champion: string): string =>
  CHAMPION_NAMES[champion] ?? champion.replace(/([a-z])([A-Z])/g, '$1 $2')
