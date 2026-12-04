/**
 * Hype-caster templates. Each event type gets 3–5 lines, picked at random so
 * posts don't repeat. Keep every line positive: honor, never shame.
 */
export type LineEvent = 'MVP' | 'VISION' | 'DAMAGE' | 'FARM' | 'WIN' | 'LOSS' | 'PENTAKILL' | 'RANK_UP'

export const LINES: Record<LineEvent, readonly string[]> = {
  MVP: [],
  VISION: [],
  DAMAGE: [],
  FARM: [],
  WIN: [],
  LOSS: [],
  PENTAKILL: [],
  RANK_UP: [],
}

export function pick<T>(lines: readonly T[]): T {
  const line = lines[Math.floor(Math.random() * lines.length)]
  if (line === undefined) throw new Error('pick() called with an empty template list')
  return line
}
