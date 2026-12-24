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
  wins: z.number().optional().catch(undefined),
  losses: z.number().optional().catch(undefined),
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

/** The events the story reads. Riot sends dozens of kinds, and any of them may lack a field. */
const timelineEvent = z.object({
  type: z.string(),
  timestamp: z.number().nonnegative(),
  killerId: z.number().optional(),
  victimId: z.number().optional(),
  assistingParticipantIds: z.array(z.number()).optional(),
  position: z.object({ x: z.number(), y: z.number() }).optional(),
  shutdownBounty: z.number().optional(),
  monsterType: z.string().optional(),
  monsterSubType: z.string().optional(),
  buildingType: z.string().optional(),
  killerTeamId: z.number().optional(),
  /** The side that lost the building. */
  teamId: z.number().optional(),
})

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
      events: z.array(timelineEvent).catch([]).optional(),
    })),
  }),
})
export type MatchTimeline = z.infer<typeof matchTimeline>

/**
 * What is kept of a timeline: 5 kB of its 800. Players are numbered from 1 in the
 * order the match lists them, and 0 is nobody. Stored as `riftRecapStory` in
 * `matches.raw`, because Riot does not serve a timeline forever.
 */
export const gameStory = z.object({
  /** Everyone's gold at each minute. */
  gold: z.array(z.array(z.number())),
  /** Second, killer, victim, who helped, where on the map, and the shutdown it paid. */
  kills: z.array(z.tuple([
    z.number(), z.number(), z.number(), z.array(z.number()), z.number(), z.number(), z.number(),
  ])),
  /** Second, what was taken, who took it, and which side got it. */
  taken: z.array(z.tuple([z.number(), z.string(), z.number(), z.number()])),
})
export type GameStory = z.infer<typeof gameStory>

/**
 * Fields used for post-game scoring and reports. Unlisted fields stay in raw storage.
 */
export const matchSummary = z.object({
  riftRecapScoring: scoringContext.optional().catch(undefined),
  riftRecapStory: gameStory.optional().catch(undefined),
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
        /** Arena only: which team of two or three, and where it finished. 0 everywhere else. */
        playerSubteamId: z.number().optional(),
        subteamPlacement: z.number().optional(),

        /** "TOP" | "JUNGLE" | "MIDDLE" | "BOTTOM" | "UTILITY", or "" on a remake and in ARAM. */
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
        challenges: z.object({
          soloKills: optionalStat,
          survivedSingleDigitHpCount: optionalStat,
          saveAllyFromDeath: optionalStat,
          outnumberedKills: optionalStat,
          enemyJungleMonsterKills: optionalStat,
          dragonTakedowns: optionalStat,
          effectiveHealAndShielding: optionalStat,
          /** How many kills behind their team was at its worst. Riot only fills it in for a win. */
          maxKillDeficit: optionalStat,
        }).optional().catch(undefined),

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

/**
 * Who a player was with. Arena splits its lobby into teams of two or three but
 * still says 100 or 200 for everyone, so there the small team is the one that counts.
 */
export const sideOf = (player: Pick<MatchParticipant, 'teamId' | 'playerSubteamId'>): number =>
  player.playerSubteamId || player.teamId
