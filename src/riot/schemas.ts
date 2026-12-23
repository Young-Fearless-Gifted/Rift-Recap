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

const optionalStat = z.number().nonnegative().optional().catch(undefined)
const phaseScore = z.number().min(0).max(1)
const referenceValues = z.tuple([z.number().nonnegative(), z.number().nonnegative(), z.number().nonnegative()])
const scoringContext = z.object({
  phases: z.record(z.string(), z.object({
    early: phaseScore.optional(),
    mid: phaseScore.optional(),
    late: phaseScore.optional(),
  })),
  championBaselines: z.record(z.string(), z.object({
    sampleSize: z.number().int().positive(),
    killParticipation: referenceValues,
    kda: referenceValues,
    damageShare: referenceValues,
    csPerMinute: referenceValues,
    goldPerMinute: referenceValues,
    visionPerMinute: referenceValues,
  })),
})
export type ScoringContext = z.infer<typeof scoringContext>
export type PhaseScores = ScoringContext['phases'][string]
export type ChampionBaseline = ScoringContext['championBaselines'][string]

export const matchTimeline = z.object({
  metadata: z.object({ matchId: z.string() }),
  info: z.object({
    participants: z.array(z.object({ participantId: z.number().int().positive(), puuid: z.string() })),
    frames: z.array(z.object({
      timestamp: z.number().nonnegative(),
      participantFrames: z.record(z.string(), z.object({
        totalGold: z.number().nonnegative(),
        xp: z.number().nonnegative(),
      })),
    })),
  }),
})
export type MatchTimeline = z.infer<typeof matchTimeline>

/**
 * Fields used for post-game scoring and reports. Unlisted fields stay in raw storage.
 */
export const matchSummary = z.object({
  riftRecapScoring: scoringContext.optional().catch(undefined),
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
        damageDealtToObjectives: optionalStat,
        totalHealsOnTeammates: optionalStat,
        totalDamageShieldedOnTeammates: optionalStat,
        timeCCingOthers: optionalStat,

        /** For moment cards. Riot reshuffles `challenges`, so a missing one costs a card, not the game. */
        objectivesStolen: optionalStat,
        challenges: z.object({ soloKills: optionalStat }).optional().catch(undefined),

        dragonKills: z.number(),
        baronKills: z.number(),
        turretTakedowns: z.number(),

        /** Highlight alerts read these directly — no challenges block needed. */
        pentaKills: z.number(),
        quadraKills: z.number(),

        /** The build, for `/rate`. Optional so a shape change costs the build, not the game. */
        item0: z.number().optional(),
        item1: z.number().optional(),
        item2: z.number().optional(),
        item3: z.number().optional(),
        item4: z.number().optional(),
        item5: z.number().optional(),
        item6: z.number().optional(),
        summoner1Id: z.number().optional(),
        summoner2Id: z.number().optional(),
        perks: z
          .object({
            styles: z.array(
              z.object({
                style: z.number(),
                selections: z.array(z.object({ perk: z.number() })),
              }),
            ),
          })
          .optional(),
      }),
    ),
  }),
})
export type MatchSummary = z.infer<typeof matchSummary>
export type MatchParticipant = MatchSummary['info']['participants'][number]
