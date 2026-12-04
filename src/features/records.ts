/** Server hall of fame. Records are bests only — never a worst-of list. */
export type RecordKey =
  | 'HIGHEST_SCORE'
  | 'MOST_KILLS'
  | 'LONGEST_WIN_STREAK'
  | 'MOST_MVPS'

/** Write the new holder before announcing, so a record announces once. */
export async function checkRecords(_guildId: string, _matchId: string): Promise<RecordKey[]> {
  throw new Error('checkRecords not implemented — M6')
}
