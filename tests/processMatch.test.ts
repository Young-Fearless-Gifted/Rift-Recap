import { describe, expect, it } from 'vitest'
import {
  FULL_SQUAD_SIZE,
  MIN_SQUAD_SIZE,
  POST_FRESHNESS_MS,
  RANKED_QUEUE_IDS,
  isFreshEnoughToPost,
  isRankedQueue,
  mvpReason,
  playedTogether,
  RANKED_GAME,
} from '../src/matches/squad.ts'
import type { ScoredPlayer } from '../src/matches/scoreLeague.ts'
import { participant } from './factories.ts'

describe('post freshness guard', () => {
  const now = 1_800_000_000_000

  it('posts a game that just finished', () => {
    expect(isFreshEnoughToPost(new Date(now - 60_000), now)).toBe(true)
  })

  it('posts a game from earlier in the session', () => {
    expect(isFreshEnoughToPost(new Date(now - 2 * 60 * 60_000), now)).toBe(true)
  })

  it('stays silent about yesterday, so a backfill cannot spam the channel', () => {
    expect(isFreshEnoughToPost(new Date(now - 24 * 60 * 60_000), now)).toBe(false)
  })

  it('cuts off exactly at the freshness window', () => {
    expect(isFreshEnoughToPost(new Date(now - POST_FRESHNESS_MS), now)).toBe(false)
    expect(isFreshEnoughToPost(new Date(now - POST_FRESHNESS_MS + 1), now)).toBe(true)
  })
})

describe('squad thresholds', () => {
  it('needs two linked players on a team', () => {
    expect(MIN_SQUAD_SIZE).toBe(2)
  })

  it('calls five a full squad', () => {
    expect(FULL_SQUAD_SIZE).toBe(5)
  })

  it('counts only ranked queues toward stats', () => {
    expect(Object.values(RANKED_QUEUE_IDS)).toEqual([420, 440, 710])
    expect(RANKED_GAME.queueId.in).toEqual([420, 440, 710])
    expect(isRankedQueue(400)).toBe(false)
  })

  it('needs two members of the same server on the same team to be together', () => {
    const lobby = [{ puuid: 'a', teamId: 100 }, { puuid: 'b', teamId: 100 }, { puuid: 'c', teamId: 200 }]
    const member = (guildId: string, puuid: string) => ({ guildId, puuid })
    expect(playedTogether(lobby, [member('g', 'a'), member('g', 'b')])).toBe(true)
    expect(playedTogether(lobby, [member('g', 'a'), member('g', 'c')])).toBe(false)
    expect(playedTogether(lobby, [member('g', 'a'), member('other', 'b')])).toBe(false)
  })
})

describe('the MVP reason', () => {
  const flat = { killParticipation: 0.5, kda: 0.5, damageShare: 0.5, csPerMinute: 0.5, goldPerMinute: 0.5, visionPerMinute: 0.5 }
  const scored = (overrides: Partial<ScoredPlayer> = {}): ScoredPlayer => ({
    puuid: 'p',
    role: 'BOTTOM',
    stats: { killParticipation: 0.64, kda: 5.5, damageShare: 0.31, csPerMinute: 8.1, goldPerMinute: 512, visionPerMinute: 0.8 },
    percentiles: flat,
    roleAdjusted: flat,
    score: 7.5,
    breakdown: { combat: 0.6, economy: 0.8, vision: 0.4, objectives: 0.5 },
    ...overrides,
  })

  it('names a stat from the strongest category, not the KDA', () => {
    expect(mvpReason(scored(), participant())).toBe('8.1 CS/m')
  })

  it('picks the stat the player stood highest on inside that category', () => {
    const combat = scored({
      breakdown: { combat: 0.9, economy: 0.5, vision: 0.4, objectives: 0.5 },
      roleAdjusted: { ...flat, damageShare: 0.95 },
    })
    expect(mvpReason(combat, participant())).toBe('31% of team damage')
  })

  it('credits a support with what they gave the team', () => {
    const support = scored({
      role: 'UTILITY',
      breakdown: { combat: 0.4, vision: 0.5, objectives: 0.3, utility: 0.9 },
    })
    expect(
      mvpReason(support, participant({ totalHealsOnTeammates: 2_400, totalDamageShieldedOnTeammates: 1_800 })),
    ).toBe('4.2k healing and shielding')
    expect(mvpReason(support, participant({ timeCCingOthers: 38.4 }))).toBe('38s of crowd control')
  })

  it('has nothing to say rather than inventing an objective', () => {
    const objectives = scored({ breakdown: { combat: 0.4, vision: 0.3, objectives: 0.9 } })
    expect(mvpReason(objectives, participant())).toBeNull()
    expect(mvpReason(objectives, participant({ dragonKills: 2, turretTakedowns: 3 }))).toBe('5 objective takedowns')
  })
})
