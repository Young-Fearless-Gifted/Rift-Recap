/**
 * What earns a moment card, and what may be written on a player's own card.
 *
 * Pure: no Prisma, Discord or env imports. One game earns at most one card,
 * named after the best thing in it. Every rule is something done well. A card
 * can come from a loss, and nothing on it says so.
 */
import { RECORD_LABELS, formatRecordValue, type RecordKey } from './alertRules.ts'

/** Best first: when a game earns several, the first one names the card. */
export const MOMENT_KEYS = [
  'PENTAKILL',
  'HISTORY',
  'FOUR_DOWN',
  'THIEF',
  'UNTOUCHABLE',
  'LEAVE_ME_ALONE',
  'MENACE',
  'EVERYWHERE',
  'LOCKED_IN',
] as const

export type MomentKey = (typeof MOMENT_KEYS)[number]

export const MOMENTS: Record<MomentKey, { readonly title: string; readonly how: string; readonly color: string }> = {
  PENTAKILL: { title: 'Pentakill', how: 'Get a pentakill', color: '#fff200' },
  HISTORY: { title: 'History', how: 'Set a server record', color: '#fff200' },
  FOUR_DOWN: { title: 'Four Down', how: 'Get a quadra kill', color: '#ff7f27' },
  THIEF: { title: 'Thief', how: 'Steal an objective', color: '#22b14c' },
  UNTOUCHABLE: { title: 'Untouchable', how: 'Win without dying', color: '#00a2e8' },
  LEAVE_ME_ALONE: { title: 'Leave Me Alone', how: 'Get 5 solo kills', color: '#ff7f27' },
  MENACE: { title: 'Menace', how: 'Get 15 kills', color: '#ed1c24' },
  EVERYWHERE: { title: 'Everywhere', how: 'Get 25 assists', color: '#c8bfe7' },
  LOCKED_IN: { title: 'Locked In', how: 'Score 7 or higher', color: '#ffffff' },
}

/** The two that only a handful of games will ever earn. They are printed in gold. */
export const isGold = (kind: MomentKey): boolean => kind === 'PENTAKILL' || kind === 'HISTORY'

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
  /** The server record this game set, if it set one. */
  readonly record: { readonly key: RecordKey; readonly value: number } | null
}

export interface MomentHit {
  readonly kind: MomentKey
  /** The number the card is about. */
  readonly value: number
  readonly record: RecordKey | null
}

/** A win without dying counts for someone who was in the fights, not for a 0/0/1. */
const TAKEDOWNS_TO_BE_THERE = 8

/** The card this game earned, or null for an ordinary one. */
export function momentOf(game: MomentGame): MomentHit | null {
  const hit = (kind: MomentKey, value: number, record: RecordKey | null = null): MomentHit => ({ kind, value, record })

  if (game.pentaKills > 0) return hit('PENTAKILL', game.pentaKills)
  if (game.record) return hit('HISTORY', game.record.value, game.record.key)
  if (game.quadraKills > 0) return hit('FOUR_DOWN', game.quadraKills)
  if (game.objectivesStolen > 0) return hit('THIEF', game.objectivesStolen)
  if (game.win && game.deaths === 0 && game.kills + game.assists >= TAKEDOWNS_TO_BE_THERE) {
    return hit('UNTOUCHABLE', game.kills + game.assists)
  }
  if (game.soloKills >= 5) return hit('LEAVE_ME_ALONE', game.soloKills)
  if (game.kills >= 15) return hit('MENACE', game.kills)
  if (game.assists >= 25) return hit('EVERYWHERE', game.assists)
  if (game.score >= 7) return hit('LOCKED_IN', game.score)
  return null
}

/** Whether a game already on file should have its card renamed, as when a record comes to light later. */
export const isBetterMoment = (next: MomentKey, held: MomentKey): boolean =>
  MOMENT_KEYS.indexOf(next) < MOMENT_KEYS.indexOf(held)

/** What the card says was done: "8 solo kills". */
export function momentLine({ kind, value, record }: MomentHit): string {
  const count = (word: string): string => `${Math.round(value)} ${word}${Math.round(value) === 1 ? '' : 's'}`
  switch (kind) {
    case 'PENTAKILL':
      return value > 1 ? `${value} pentakills` : 'Took down all five'
    case 'HISTORY':
      return record ? `${RECORD_LABELS[record]}: ${formatRecordValue(record, value)}` : 'Set a server record'
    case 'FOUR_DOWN':
      return value > 1 ? `${value} quadra kills` : 'Quadra kill'
    case 'THIEF':
      return `${count('objective')} stolen`
    case 'UNTOUCHABLE':
      return 'Won without dying'
    case 'LEAVE_ME_ALONE':
      return count('solo kill')
    case 'MENACE':
      return count('kill')
    case 'EVERYWHERE':
      return count('assist')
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
