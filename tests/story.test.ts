import { describe, expect, it } from 'vitest'
import { climbedFrom, sideStory, storyOf } from '../src/matches/story.ts'
import { matchTimeline, type GameStory, type MatchSummary } from '../src/riot/schemas.ts'
import { match, participant } from './factories.ts'

/** Ten players, five a side. Side 100 won unless told otherwise. */
const lobby = (won = 100) =>
  Array.from({ length: 10 }, (_, n) => {
    const teamId = n < 5 ? 100 : 200
    return participant({ puuid: `p${n}`, teamId, win: teamId === won })
  })

/** A game from its gold lead a minute and its kills, "a" for side 100 and "b" for side 200, one every 30 seconds. */
function game({ lead = [0], kills = '', taken = [], won = 100, minutes = 30 }: {
  lead?: number[]; kills?: string; taken?: GameStory['taken']; won?: number; minutes?: number
} = {}): MatchSummary {
  const riftRecapStory: GameStory = {
    gold: lead.map((gold) => [10_000 + gold, ...Array.from({ length: 4 }, () => 0), 10_000, ...Array.from({ length: 4 }, () => 0)]),
    kills: [...kills].map((side, n) => (side === 'a' ? [n * 30, 1, 6, [], 0, 0, 0] : [n * 30, 6, 1, [], 0, 0, 0])),
    taken,
  }
  return { ...match(lobby(won), { gameDuration: minutes * 60 }), riftRecapStory }
}
const line = (options: Parameters<typeof game>[0], side = 100) => sideStory(game(options), side)?.line

describe('the story of a win', () => {
  it('is the hole they climbed out of, when it was deep enough', () => {
    const kills = `${'b'.repeat(9)}${'a'.repeat(8)}ba`
    expect(line({ kills, lead: [0, 0, -1_000, -2_500, -4_300, 900] })).toBe(
      'They came back from 9 kills and 4,300 gold down at 4 minutes, taking 9 of the last 10 kills.',
    )
    expect(line({ lead: [0, -3_000, -6_200, 2_000] })).toBe('They came back from 6,200 gold down at 2 minutes.')
  })

  it('is a short game, a run of kills or a lead they never lost', () => {
    expect(line({ lead: [0, -400, 9_100], minutes: 21 })).toBe('They ended it in 21 minutes, 9,100 gold ahead.')
    expect(line({ kills: `ab${'a'.repeat(8)}`, lead: Array(20).fill(-10) })).toBe('They took 8 kills in a row from 1:00.')
    expect(line({ lead: [0, -100, 200, 900, 1_500] })).toBe('They led in gold from the 2nd minute to the last.')
  })

  it('can name who it was about', () => {
    expect(sideStory(game({ lead: [0, -6_000, 100] }), 100, 'fumu’s team')?.line).toMatch(/^fumu’s team came back from 6,000/)
  })
})

describe('the story of a loss', () => {
  const lost = { won: 200 }

  it('is the best true thing about it', () => {
    expect(line({ ...lost, kills: `bb${'a'.repeat(7)}bbb`, lead: [0, -500] })).toBe('They took 7 kills in a row from 1:00.')
    expect(line({ ...lost, lead: [0, -6_300, 200, -4_000] })).toBe('They came back from 6,300 gold down to draw level at 2 minutes.')
    expect(line({ ...lost, taken: [[600, 'BARON_NASHOR', 1, 100], [700, 'TOWER', 6, 200]] })).toBe('They took a Baron.')
  })

  it('never says they were ahead, because everyone reads that as thrown away', () => {
    const story = sideStory(game({ ...lost, lead: [0, 4_000, 9_000, 3_000, -2_000], kills: 'aaaabbbb' }), 100)
    expect(story?.line).toBeNull()
  })

  it('has nothing to say rather than something unkind', () => {
    expect(line({ ...lost, lead: [0, -2_000, -9_000], kills: 'bbbbbbbbbbbb' })).toBeNull()
  })
})

describe('how far a side climbed', () => {
  it('counts kills and gold, and only for the side that won', () => {
    const match = game({ kills: `${'b'.repeat(11)}${'a'.repeat(14)}`, lead: [0, -6_400, 800] })
    expect(climbedFrom(match, 100)).toEqual({ kills: 11, gold: 6_400 })
    expect(climbedFrom(match, 200)).toBeNull()
  })

  it('goes by Riot’s own count for a game with no story', () => {
    const { riftRecapStory: _, ...plain } = game()
    plain.info.participants[0]!.challenges = { maxKillDeficit: 12 }
    expect(climbedFrom(plain, 100)).toEqual({ kills: 12, gold: 0 })
    expect(sideStory(plain, 100)).toBeNull()
  })
})

describe('what is kept of a timeline', () => {
  const timeline = (matchId = 'NA1_TEST') => matchTimeline.parse({
    metadata: { matchId },
    info: {
      // Numbered the other way round, which the puuids have to sort out.
      participants: Array.from({ length: 10 }, (_, n) => ({ participantId: 10 - n, puuid: `p${n}` })),
      frames: [{
        timestamp: 60_000,
        participantFrames: Object.fromEntries(Array.from({ length: 10 }, (_, n) => [
          String(10 - n), { totalGold: 500 + n, xp: 0 },
        ])),
        events: [
          { type: 'CHAMPION_KILL', timestamp: 61_400, killerId: 10, victimId: 5, assistingParticipantIds: [9], position: { x: 10.6, y: 20 }, shutdownBounty: 150 },
          { type: 'ELITE_MONSTER_KILL', timestamp: 62_000, killerId: 10, killerTeamId: 100, monsterType: 'DRAGON', monsterSubType: 'ELDER_DRAGON' },
          { type: 'BUILDING_KILL', timestamp: 63_000, killerId: 0, teamId: 200, buildingType: 'TOWER_BUILDING' },
          { type: 'ITEM_PURCHASED', timestamp: 64_000 },
        ],
      }],
    },
  })

  it('is the gold, the kills and what was taken, by the players’ places in the match', () => {
    expect(storyOf(match(lobby()), timeline())).toEqual({
      gold: [[500, 501, 502, 503, 504, 505, 506, 507, 508, 509]],
      kills: [[61, 1, 6, [2], 11, 20, 150]],
      // Riot names the side that lost a tower. The other one took it.
      taken: [[62, 'ELDER', 1, 100], [63, 'TOWER', 0, 100]],
    })
  })

  it('is nothing when it belongs to another game', () => {
    expect(storyOf(match(lobby()), timeline('NA1_OTHER'))).toBeUndefined()
  })
})
