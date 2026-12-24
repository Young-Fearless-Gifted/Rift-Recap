import { describe, expect, it } from 'vitest'
import {
  FULL_SQUAD_SIZE,
  MIN_SQUAD_SIZE,
  POST_FRESHNESS_MS,
  RANKED_QUEUE_IDS,
  isFreshEnoughToPost,
  isFriendsQueue,
  isRankedQueue,
  isRiftQueue,
  playedTogether,
  squadHeading,
  RANKED_GAME,
} from '../src/matches/squad.ts'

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

  it('goes by the small team in Arena, where Riot puts everyone on side 100 or 200', () => {
    const lobby = [1, 1, 2].map((playerSubteamId, n) => ({ puuid: `p${n}`, teamId: 100, playerSubteamId }))
    const linked = (...puuids: string[]) => puuids.map((puuid) => ({ guildId: 'g', puuid }))
    expect(playedTogether(lobby, linked('p0', 'p1'))).toBe(true)
    expect(playedTogether(lobby, linked('p1', 'p2'))).toBe(false)
  })

  it('takes any mode friends play, except customs, bots and the tutorial', () => {
    for (const queue of [400, 450, 480, 1700, 1900, 2300, 99_999]) expect(isFriendsQueue(queue), String(queue)).toBe(true)
    for (const queue of [0, 420, 870, 1810, 2000]) expect(isFriendsQueue(queue), String(queue)).toBe(false)
  })

  it('knows which modes have lanes', () => {
    expect([420, 400, 480].every(isRiftQueue)).toBe(true)
    expect([450, 1700, 2400].some(isRiftQueue)).toBe(false)
  })

  it('names a group by its size, and five in the premade queue differently', () => {
    expect([2, 3, 4, 5].map((size) => squadHeading(size, 440))).toEqual(['DUO', 'TRIO', 'FOUR-STACK', 'FIVE-STACK'])
    // Five friends are what Ranked 5s asks for, so it is not something they pulled off.
    expect(squadHeading(5, 710)).toBe('THE FIVE')
    expect(squadHeading(4, 710)).toBe('FOUR-STACK')
  })
})
