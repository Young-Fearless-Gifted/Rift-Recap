/** Pairs need at least this many games together before they show up. */
export const MIN_DUO_GAMES = 3

export interface DuoRecord {
  readonly puuidA: string
  readonly puuidB: string
  readonly wins: number
  readonly losses: number
}

/** SQL aggregate over performances joined to squad_games — not a stored table. */
export async function duoRecords(_guildId: string): Promise<DuoRecord[]> {
  throw new Error('duoRecords not implemented — M5')
}

/** Which lineup of five has the best win rate together. */
export async function bestFive(_guildId: string): Promise<string[]> {
  throw new Error('bestFive not implemented — M5')
}
