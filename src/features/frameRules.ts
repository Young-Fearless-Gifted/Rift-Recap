/**
 * The frames a card can wear, and the quest that unlocks each one.
 *
 * Pure: no Prisma, Discord or env imports. A frame is only ever earned by
 * playing. The fills are plain CSS, which the page and the picture engine both
 * understand, so a card looks the same in both.
 */
import { MILESTONE_LADDERS, type MilestoneKey } from './alertRules.ts'

export const FRAME_KEYS = [
  'BLUE', 'HOOD', 'CAUTION', 'FIRE', 'RAINBOW',
  'GREEN', 'CANDY', 'CROWN', 'MIDNIGHT',
  'PURPLE', 'JESTER', 'CIRCUS',
] as const

export type FrameKey = (typeof FRAME_KEYS)[number]

export interface Frame {
  readonly title: string
  readonly fill: string
  /** The quest that unlocks it: this rung of this ladder. */
  readonly quest: MilestoneKey
  readonly rung: number
}

const stripes = (width: number, ...colors: readonly string[]): string =>
  `repeating-linear-gradient(135deg, ${colors
    .flatMap((color, n) => [`${color} ${n * width}px`, `${color} ${(n + 1) * width}px`])
    .join(', ')})`

export const FRAMES: Record<FrameKey, Frame> = {
  BLUE: { title: 'Blue', fill: '#00a2e8', quest: 'GAMES_PLAYED', rung: 25 },
  HOOD: { title: 'The Hood', fill: 'linear-gradient(90deg, #0b0b0d 50%, #880015 50%)', quest: 'GAMES_PLAYED', rung: 50 },
  CAUTION: { title: 'Caution', fill: stripes(14, '#fff200', '#0b0b0d'), quest: 'GAMES_PLAYED', rung: 100 },
  FIRE: { title: 'On Fire', fill: 'linear-gradient(180deg, #fff200, #ff7f27 45%, #ed1c24)', quest: 'GAMES_PLAYED', rung: 250 },
  RAINBOW: {
    title: 'Rainbow',
    fill: 'linear-gradient(135deg, #ed1c24, #ff7f27, #fff200, #22b14c, #00a2e8, #3f48cc, #a349a4)',
    quest: 'GAMES_PLAYED', rung: 500,
  },
  GREEN: { title: 'Green', fill: '#22b14c', quest: 'MVP_COUNT', rung: 1 },
  CANDY: { title: 'Candy', fill: stripes(12, '#ed1c24', '#ffffff'), quest: 'MVP_COUNT', rung: 5 },
  CROWN: {
    title: 'The Crown', fill: 'linear-gradient(135deg, #fff7a8, #ffc90e 30%, #fff7a8 50%, #ffc90e 70%, #fff7a8)',
    quest: 'MVP_COUNT', rung: 10,
  },
  MIDNIGHT: { title: 'Midnight', fill: 'linear-gradient(160deg, #3f48cc, #7092be 50%, #a349a4)', quest: 'MVP_COUNT', rung: 25 },
  PURPLE: { title: 'Purple', fill: '#a349a4', quest: 'CHAMPION_POOL', rung: 5 },
  JESTER: { title: 'Jester', fill: stripes(14, '#880015', '#ffc90e'), quest: 'CHAMPION_POOL', rung: 10 },
  CIRCUS: { title: 'The Circus', fill: stripes(14, '#ed1c24', '#fff200', '#00a2e8', '#22b14c'), quest: 'CHAMPION_POOL', rung: 20 },
}

/** The frame a rung unlocks. Not every rung has one. */
export const frameAt = (quest: MilestoneKey, rung: number): FrameKey | null =>
  FRAME_KEYS.find((key) => FRAMES[key].quest === quest && FRAMES[key].rung === rung) ?? null

/**
 * Every frame someone has unlocked, from the milestones on record. Only the
 * highest rung is written when a history is read in at once, so a rung counts
 * for every frame below it too.
 */
export function framesUnlocked(
  milestones: readonly { readonly key: string; readonly detail: string }[],
): FrameKey[] {
  const reached = new Map<string, number>()
  for (const { key, detail } of milestones) {
    if (key in MILESTONE_LADDERS) reached.set(key, Math.max(reached.get(key) ?? 0, Number(detail)))
  }
  return FRAME_KEYS.filter((key) => (reached.get(FRAMES[key].quest) ?? 0) >= FRAMES[key].rung)
}
