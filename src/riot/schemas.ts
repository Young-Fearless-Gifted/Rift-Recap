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
  /** Riot's own vocabulary — stored as String so a new tier never breaks a write. */
  tier: z.string(),
  /** Division, I-IV. Riot calls it `rank`. */
  rank: z.string(),
  leaguePoints: z.number(),
})
export type LeagueEntry = z.infer<typeof leagueEntry>

/**
 * A narrow view of a League match — only the fields M0 prints.
 *
 * Match payloads carry hundreds of fields. The full schema the scorer needs is
 * written in M2, once those fields are settled; this one stays small on purpose.
 * Unlisted fields are ignored rather than rejected, so Riot adding one is harmless.
 */
export const matchSummary = z.object({
  metadata: z.object({
    matchId: z.string(),
  }),
  info: z.object({
    queueId: z.number(),
    /** Epoch ms. Always present. */
    gameCreation: z.number(),
    /** Epoch ms. Present on modern matches; falls back to gameCreation. */
    gameStartTimestamp: z.number().optional(),
    /** Seconds. */
    gameDuration: z.number(),
    teams: z.array(
      z.object({
        teamId: z.number(),
        win: z.boolean(),
        objectives: z.object({
          baron: z.object({ kills: z.number() }),
          dragon: z.object({ kills: z.number() }),
          tower: z.object({ kills: z.number() }),
          champion: z.object({ kills: z.number() }),
          riftHerald: z.object({ kills: z.number() }),
        }),
      }),
    ),

    participants: z.array(
      z.object({
        puuid: z.string(),
        championName: z.string(),
        kills: z.number(),
        deaths: z.number(),
        assists: z.number(),
        win: z.boolean(),
        teamId: z.number(),

        /** "TOP" | "JUNGLE" | "MIDDLE" | "BOTTOM" | "UTILITY", or "" on a remake. */
        teamPosition: z.string(),

        totalDamageDealtToChampions: z.number(),
        totalDamageTaken: z.number(),
        damageSelfMitigated: z.number(),
        visionScore: z.number(),
        totalMinionsKilled: z.number(),
        neutralMinionsKilled: z.number(),
        goldEarned: z.number(),

        dragonKills: z.number(),
        baronKills: z.number(),
        turretTakedowns: z.number(),

        /** Highlight alerts read these directly — no challenges block needed. */
        pentaKills: z.number(),
        quadraKills: z.number(),
      }),
    ),
  }),
})
export type MatchSummary = z.infer<typeof matchSummary>
export type MatchParticipant = MatchSummary['info']['participants'][number]
