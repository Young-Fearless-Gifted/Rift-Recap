export type MilestoneKey = 'TENTH_MVP' | 'HUNDREDTH_GAME' | 'FIRST_WIN_ON_CHAMPION'

/** Persist to `milestones` before announcing, so each one fires exactly once. */
export async function checkMilestones(_guildId: string, _puuid: string): Promise<MilestoneKey[]> {
  throw new Error('checkMilestones not implemented — M6')
}
