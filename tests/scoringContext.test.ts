import { describe, expect, it, vi } from 'vitest'
import { RiotClient } from '../src/riot/client.ts'
import { RateLimiter } from '../src/riot/rateLimiter.ts'
import type { MatchTimeline } from '../src/riot/schemas.ts'
import { matchSummary } from '../src/riot/schemas.ts'
import { scoreLobby } from '../src/matches/scoreLeague.ts'
import { championBaselines, timelinePhaseScores, type ChampionSample } from '../src/matches/scoringContext.ts'
import { match, participant } from './factories.ts'

const support = participant({
  puuid: 'support', teamPosition: 'UTILITY', championName: 'Sona', visionScore: 39,
  kills: 1, deaths: 2, assists: 8, goldEarned: 9_000, totalDamageDealtToChampions: 7_000,
  totalHealsOnTeammates: 2_000, totalDamageShieldedOnTeammates: 1_000, timeCCingOthers: 20,
  damageDealtToObjectives: 1_200,
})
const opponent = participant({
  ...support, puuid: 'opponent', teamId: 200, championName: 'Nami', visionScore: 32,
})
const filler = Array.from({ length: 8 }, (_, index) => participant({
  puuid: `filler-${index}`, teamId: index < 4 ? 100 : 200, visionScore: 10 + index,
  totalHealsOnTeammates: 0, totalDamageShieldedOnTeammates: 0, timeCCingOthers: 8,
  damageDealtToObjectives: 4_000,
}))

const score = (changes: Partial<typeof support> = {}) =>
  scoreLobby(match([{ ...support, ...changes }, opponent, ...filler])).get('support')!

describe('expanded performance score', () => {
  it('rewards better vision after the player already leads the lobby', () => {
    const good = score()
    const excellent = score({ visionScore: 105 })
    expect(good.percentiles.visionPerMinute).toBe(1)
    expect(excellent.percentiles.visionPerMinute).toBe(1)
    expect(excellent.score).toBeGreaterThan(good.score)
  })

  it('credits objectives and ally healing independently of the final KDA', () => {
    const original = score()
    const objectives = score({ dragonKills: 2, baronKills: 1, damageDealtToObjectives: 12_000 })
    const utility = score({ totalHealsOnTeammates: 12_000 })
    expect(objectives.stats.kda).toBe(original.stats.kda)
    expect(objectives.breakdown.objectives).toBeGreaterThan(original.breakdown.objectives)
    expect(objectives.score).toBeGreaterThan(original.score)
    expect(utility.breakdown.utility).toBeGreaterThan(original.breakdown.utility!)
    expect(utility.score).toBeGreaterThan(original.score)
    expect(original.breakdown.economy).toBeUndefined()
  })

  it('scores older raw matches without inventing missing phases or utility', () => {
    const old = matchSummary.parse(match([participant({ puuid: 'historical' })]))
    const result = scoreLobby(old).get('historical')!
    expect(result.score).toBeGreaterThanOrEqual(0)
    expect(result.score).toBeLessThanOrEqual(10)
    expect(result.breakdown.phases).toBeUndefined()
    expect(result.breakdown.utility).toBeUndefined()
  })
})

const timeline = (frames: MatchTimeline['info']['frames']): MatchTimeline => ({
  metadata: { matchId: 'NA1_TEST' },
  info: {
    participants: [{ puuid: 'opponent', participantId: 7 }, { puuid: 'support', participantId: 3 }],
    frames,
  },
})
const frame = (timestamp: number, gold: number, otherGold: number) => ({
  timestamp,
  participantFrames: {
    '3': { totalGold: gold, xp: gold },
    '7': { totalGold: otherGold, xp: otherGold },
  },
})

describe('post-game timeline', () => {
  it('reads and validates the completed-match timeline through the Riot client', async () => {
    const payload = timeline([frame(0, 500, 500)])
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json(payload))
    vi.stubGlobal('fetch', fetch)
    try {
      const client = new RiotClient('test-key', new RateLimiter())
      await expect(client.getMatchTimeline('NA1_TEST')).resolves.toEqual(payload)
      expect(fetch.mock.calls[0]?.[0]).toBe('https://americas.api.riotgames.com/lol/match/v5/matches/NA1_TEST/timeline')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('uses timestamps and separates early, mid, and late gains', () => {
    const game = match([support, opponent], { gameDuration: 2_200 })
    const frames = [
      frame(0, 500, 500), frame(293_000, 2_500, 1_500),
      frame(595_000, 4_500, 2_500), frame(899_000, 6_500, 3_500),
      frame(1_193_000, 7_500, 5_500), frame(1_494_000, 8_500, 7_500),
      frame(1_798_000, 9_500, 9_500), frame(2_093_000, 11_500, 10_500),
    ]
    const phases = timelinePhaseScores(game, timeline(frames))
    expect(phases.support).toEqual({ early: 0.75, mid: 0.25, late: 0.75 })
    expect(phases.opponent).toEqual({ early: 0.25, mid: 0.75, late: 0.25 })

    const enriched = { ...game, riftRecapScoring: { phases, championBaselines: {} } }
    const withPhases = scoreLobby(enriched).get('support')!
    expect(withPhases.breakdown.phases).toEqual(phases.support)
    expect(withPhases.score).not.toBe(scoreLobby(game).get('support')!.score)
  })

  it('skips stale frames, wrong match IDs, and ambiguous roles', () => {
    const frames = [frame(0, 500, 500), frame(200_000, 1_500, 1_000), frame(301_000, 9_000, 2_000)]
    expect(timelinePhaseScores(match([support, opponent]), timeline(frames))).toEqual({})
    expect(timelinePhaseScores(match([support, opponent, { ...opponent, puuid: 'duplicate' }]),
      timeline([frame(0, 500, 500), frame(299_000, 1_500, 1_000)]))).toEqual({})
    expect(timelinePhaseScores(match([support, opponent]), {
      ...timeline(frames), metadata: { matchId: 'NA1_OTHER' },
    })).toEqual({})
  })
})

describe('champion and position reference', () => {
  const sample: ChampionSample = {
    puuid: 'only-one', champion: 'Sona', role: 'UTILITY', killParticipation: 0.28,
    kda: 1.5, damageShare: 0.06, csPerMinute: 0.8, goldPerMinute: 235, visionPerMinute: 0.8,
  }
  it('requires 24 matches and three players and applies a bounded adjustment', () => {
    expect(championBaselines(Array(30).fill(sample))).toEqual({})
    const varied = Array.from({ length: 24 }, (_, i) => ({ ...sample, puuid: `player-${i % 3}` }))
    expect(championBaselines(varied.slice(1))).toEqual({})
    const baselines = championBaselines(varied)
    expect(baselines['UTILITY:Sona']?.sampleSize).toBe(24)
    const game = match([support, opponent, ...filler])
    const parsed = matchSummary.parse({ ...game, riftRecapScoring: { phases: {}, championBaselines: baselines } })
    const adjusted = scoreLobby(parsed).get('support')!
    expect(adjusted.breakdown.championSampleSize).toBe(24)
    expect(adjusted.score).not.toBe(score().score)
    expect(Math.abs(adjusted.score - score().score)).toBeLessThanOrEqual(1)
  })
})
