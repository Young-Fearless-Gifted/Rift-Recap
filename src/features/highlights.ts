/** Instant alerts, posted as their own message right after the game. All positive. */
export type HighlightKey =
  | 'PENTAKILL'
  | 'QUADRAKILL'
  | 'RANK_UP'
  | 'TFT_FIRST'
  | 'TFT_LOBBY_CHAMPION'

export async function checkHighlights(_matchId: string): Promise<HighlightKey[]> {
  throw new Error('checkHighlights not implemented — M6')
}
