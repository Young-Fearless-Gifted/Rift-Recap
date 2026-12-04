/** Weekly awards. Awards only — there is no worst-of list. */
export type AwardKey =
  | 'MOST_MVPS'
  | 'BEST_SINGLE_GAME'
  | 'BIGGEST_LP_CLIMB'
  | 'MOST_IMPROVED'
  | 'LONGEST_WIN_STREAK'
  | 'DUO_OF_THE_WEEK'

export async function weeklyAwards(_guildId: string): Promise<Map<AwardKey, string>> {
  throw new Error('weeklyAwards not implemented — M7')
}
