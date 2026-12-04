import { z } from 'zod'

/**
 * Riot's JSON is validated at the boundary: a shape change should fail loudly
 * here rather than produce a wrong score three layers in.
 */
export const riotAccount = z.object({
  puuid: z.string(),
  gameName: z.string(),
  tagLine: z.string(),
})
export type RiotAccount = z.infer<typeof riotAccount>

export const matchIdList = z.array(z.string())

export const leagueEntry = z.object({
  queueType: z.string(),
  tier: z.string(),
  rank: z.string(),
  leaguePoints: z.number(),
})
export type LeagueEntry = z.infer<typeof leagueEntry>

// Full match payloads are validated in M2, when the fields the scorer needs are settled.
