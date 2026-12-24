/**
 * What earns a moment card, and what may be written on a player's own card.
 *
 * Pure: no Prisma, Discord or env imports. One game earns at most one card,
 * named after the best thing in it. Every rule is something done well. A card
 * can come from a loss, and nothing on it says so.
 */
import { RECORD_UNITS, formatRecordValue, type RecordKey } from './alertRules.ts'

/**
 * Best first: when a game earns several, the first one names the card. The
 * order is how rare each one was in the first 288 games on record, so the
 * common ones only name a game that had nothing better in it.
 */
export const MOMENT_KEYS = [
  'PENTAKILL',
  'HISTORY',
  'FOUR_DOWN',
  'THIEF',
  'STILL_BREATHING',
  'INVADER',
  'GUARDIAN',
  'OUTNUMBERED',
  'COMEBACK',
  'THE_WALL',
  'UNTOUCHABLE',
  'LIFELINE',
  'DRAGON_SLAYER',
  'MENACE',
  'EVERYWHERE',
  'NIGHT_LIGHT',
  'LEAVE_ME_ALONE',
  'LOCKED_IN',
] as const

export type MomentKey = (typeof MOMENT_KEYS)[number]

/** Each kind has a colour of its own out of Paint's palette. It fills the ribbon and the picture behind the card. */
export const MOMENTS: Record<MomentKey, { readonly title: string; readonly how: string; readonly color: string }> = {
  PENTAKILL: { title: 'Pentakill', how: 'Get a pentakill', color: '#fff200' },
  HISTORY: { title: 'History', how: 'Set a server record', color: '#ffc90e' },
  FOUR_DOWN: { title: 'Four Down', how: 'Get a quadra kill', color: '#a349a4' },
  THIEF: { title: 'Thief', how: 'Steal an objective', color: '#22b14c' },
  STILL_BREATHING: { title: 'Still Breathing', how: 'Live through a fight on under 10 health', color: '#ffaec9' },
  INVADER: { title: 'Invader', how: 'Take 20 monsters from the enemy jungle', color: '#b97a57' },
  GUARDIAN: { title: 'Guardian Angel', how: 'Save an ally from death 5 times', color: '#efe4b0' },
  OUTNUMBERED: { title: 'Outnumbered', how: 'Get 5 kills while outnumbered', color: '#7092be' },
  COMEBACK: { title: 'Never Surrender', how: 'Win from 10 kills or 6,000 gold down', color: '#b5e61d' },
  THE_WALL: { title: 'The Wall', how: 'Shrug off 80,000 damage', color: '#c3c3c3' },
  UNTOUCHABLE: { title: 'Untouchable', how: 'Win without dying', color: '#00a2e8' },
  LIFELINE: { title: 'Lifeline', how: 'Heal and shield allies for 20,000', color: '#99d9ea' },
  DRAGON_SLAYER: { title: 'Dragon Slayer', how: 'Take down 5 dragons', color: '#880015' },
  MENACE: { title: 'Menace', how: 'Get 15 kills', color: '#ed1c24' },
  EVERYWHERE: { title: 'Everywhere', how: 'Get 25 assists', color: '#c8bfe7' },
  NIGHT_LIGHT: { title: 'Night Light', how: 'Reach 120 vision score', color: '#3f48cc' },
  LEAVE_ME_ALONE: { title: 'Leave Me Alone', how: 'Get 5 solo kills', color: '#ff7f27' },
  LOCKED_IN: { title: 'Locked In', how: 'Score 7 or higher', color: '#ffffff' },
}

/** Black or white, whichever can be read on this colour. */
export function inkOn(color: string): string {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) => {
    const channel = Number.parseInt(color.slice(at, at + 2), 16) / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue > 0.14 ? '#0b0b0d' : '#ffffff'
}

/**
 * Printed in gold: a pentakill for good, and History for as long as nobody has
 * beaten the record. That keeps gold to a handful however old the server gets.
 */
export const isGold = (kind: MomentKey, stillTheRecord: boolean): boolean =>
  kind === 'PENTAKILL' || (kind === 'HISTORY' && stillTheRecord)

export interface MomentGame {
  readonly win: boolean
  readonly kills: number
  readonly deaths: number
  readonly assists: number
  readonly score: number
  readonly pentaKills: number
  readonly quadraKills: number
  readonly soloKills: number
  readonly objectivesStolen: number
  /** Fights they walked out of on less than 10 health. */
  readonly closeCalls: number
  readonly alliesSaved: number
  readonly outnumberedKills: number
  readonly enemyJungle: number
  readonly dragons: number
  readonly healing: number
  readonly mitigated: number
  readonly vision: number
  /** The hole their team climbed out of to win, or null. */
  readonly comeback: { readonly kills: number; readonly gold: number } | null
  /** The server record this game set, if it set one. */
  readonly record: { readonly key: RecordKey; readonly value: number } | null
  /** False in ARAM and the like, where 15 kills is an ordinary night. */
  readonly rift: boolean
}

export interface MomentHit {
  readonly kind: MomentKey
  /** The number the card is about. */
  readonly value: number
  readonly record: RecordKey | null
}

/** A win without dying counts for someone who was in the fights, not for a 0/0/1. */
const TAKEDOWNS_TO_BE_THERE = 8

const COMEBACK_KILLS = 10
const COMEBACK_GOLD = 6_000

/** The card this game earned, or null for an ordinary one. */
export function momentOf(game: MomentGame): MomentHit | null {
  const hit = (kind: MomentKey, value: number, record: RecordKey | null = null): MomentHit => ({ kind, value, record })

  if (game.pentaKills > 0) return hit('PENTAKILL', game.pentaKills)
  if (!game.rift) return null
  if (game.record) return hit('HISTORY', game.record.value, game.record.key)
  if (game.quadraKills > 0) return hit('FOUR_DOWN', game.quadraKills)
  if (game.objectivesStolen > 0) return hit('THIEF', game.objectivesStolen)
  if (game.closeCalls > 0) return hit('STILL_BREATHING', game.closeCalls)
  if (game.enemyJungle >= 20) return hit('INVADER', game.enemyJungle)
  if (game.alliesSaved >= 5) return hit('GUARDIAN', game.alliesSaved)
  if (game.outnumberedKills >= 5) return hit('OUTNUMBERED', game.outnumberedKills)
  if (game.win && game.comeback) {
    if (game.comeback.kills >= COMEBACK_KILLS) return hit('COMEBACK', game.comeback.kills)
    // Gold is always in the thousands, which is how the line below knows which one it was.
    if (game.comeback.gold >= COMEBACK_GOLD) return hit('COMEBACK', game.comeback.gold)
  }
  if (game.mitigated >= 80_000) return hit('THE_WALL', game.mitigated)
  if (game.win && game.deaths === 0 && game.kills + game.assists >= TAKEDOWNS_TO_BE_THERE) {
    return hit('UNTOUCHABLE', game.kills + game.assists)
  }
  if (game.healing >= 20_000) return hit('LIFELINE', game.healing)
  if (game.dragons >= 5) return hit('DRAGON_SLAYER', game.dragons)
  if (game.kills >= 15) return hit('MENACE', game.kills)
  if (game.assists >= 25) return hit('EVERYWHERE', game.assists)
  if (game.vision >= 120) return hit('NIGHT_LIGHT', game.vision)
  if (game.soloKills >= 5) return hit('LEAVE_ME_ALONE', game.soloKills)
  if (game.score >= 7) return hit('LOCKED_IN', game.score)
  return null
}

/**
 * Whether a game that already has a card should have it renamed. Only for a
 * record that came to light later, or a pentakill: someone may be wearing the
 * old name as a title, and a new kind of card is no reason to take it off them.
 */
export const isBetterMoment = (next: MomentKey, held: MomentKey): boolean =>
  (next === 'PENTAKILL' || next === 'HISTORY') && MOMENT_KEYS.indexOf(next) < MOMENT_KEYS.indexOf(held)

/** What the card says was done: "8 solo kills". */
export function momentLine({ kind, value, record }: MomentHit): string {
  const whole = Math.round(value)
  const count = (word: string, many = `${word}s`): string => `${whole.toLocaleString('en-US')} ${whole === 1 ? word : many}`
  const thousands = `${Math.floor(value / 1_000)}k`
  switch (kind) {
    case 'PENTAKILL':
      return value > 1 ? `${value} pentakills` : 'Took down all five'
    case 'HISTORY':
      return record ? `Record: ${formatRecordValue(record, value)} ${RECORD_UNITS[record] ?? ''}`.trim() : 'Set a server record'
    case 'FOUR_DOWN':
      return value > 1 ? `${value} quadra kills` : 'Quadra kill'
    case 'THIEF':
      return `${count('objective')} stolen`
    case 'STILL_BREATHING':
      return 'Lived on under 10 health'
    case 'INVADER':
      return `${whole} enemy jungle monsters`
    case 'GUARDIAN':
      return `Saved an ally ${whole} times`
    case 'OUTNUMBERED':
      return `${count('kill')} while outnumbered`
    case 'COMEBACK':
      return value >= 1_000 ? `Won from ${thousands} gold down` : `Won from ${count('kill')} down`
    case 'THE_WALL':
      return `Shrugged off ${thousands} damage`
    case 'UNTOUCHABLE':
      return 'Won without dying'
    case 'LIFELINE':
      return `${thousands} healed and shielded`
    case 'DRAGON_SLAYER':
      return count('dragon')
    case 'LEAVE_ME_ALONE':
      return count('solo kill')
    case 'MENACE':
      return count('kill')
    case 'EVERYWHERE':
      return count('assist')
    case 'NIGHT_LIGHT':
      return `${whole} vision score`
    case 'LOCKED_IN':
      return `${value.toFixed(1)} performance score`
  }
}

export const QUOTE_LIMIT = 60

/** Links and pings have no place on a card other people have to look at. */
const NOT_A_QUOTE = /https?:|www\.|discord\.(gg|com)|<[@#&:]|@everyone|@here/i

/** A quote fit to print, or why it is not. An empty one takes the quote off. */
export function cleanQuote(text: string): { readonly quote: string | null } | { readonly problem: string } {
  const quote = text.replace(/\s+/g, ' ').trim().replace(/^["“”]+|["“”]+$/g, '')
  if (quote === '') return { quote: null }
  if ([...quote].length > QUOTE_LIMIT) return { problem: `Keep it to ${QUOTE_LIMIT} characters.` }
  if (NOT_A_QUOTE.test(quote)) return { problem: 'Links and mentions can’t go on a card.' }
  return { quote }
}
