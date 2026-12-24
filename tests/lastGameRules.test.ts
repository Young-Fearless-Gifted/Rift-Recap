import { describe, expect, it } from 'vitest'
import { standoutNumbers } from '../src/features/lastGameRules.ts'
import { match, participant } from './factories.ts'

/** Ten players who all did the same, except for what `mine` changes on the first. */
const lobby = (mine: Parameters<typeof participant>[0]) =>
  match(Array.from({ length: 10 }, (_, n) => participant({
    puuid: `p${n}`, teamId: n < 5 ? 100 : 200, kills: 4, assists: 4, totalDamageDealtToChampions: 10_000,
    totalMinionsKilled: 150, visionScore: 20, turretTakedowns: 1, ...(n === 0 ? mine : {}),
  })))

describe('what someone did best in a game', () => {
  it('is whatever beat the most of the lobby', () => {
    expect(standoutNumbers(lobby({ totalDamageDealtToChampions: 60_000, challenges: { soloKills: 3 } }), 'p0')).toEqual([
      { value: '60%', label: 'of the damage', did: 'did 60% of the damage' },
      { value: '3', label: 'solo kills', did: 'got 3 solo kills' },
    ])
    expect(standoutNumbers(lobby({ visionScore: 80, turretTakedowns: 9 }), 'p0')).toEqual([
      { value: '80', label: 'vision score', did: 'reached 80 vision score' },
      { value: '9', label: 'objectives', did: 'helped take 9 objectives' },
    ])
  })

  it('leaves farm, vision and objectives out of a mode with none', () => {
    const { metadata, info } = lobby({ visionScore: 80, turretTakedowns: 9, totalMinionsKilled: 400 })
    const aram = standoutNumbers({ metadata, info: { ...info, queueId: 450 } }, 'p0', 3)
    expect(aram.map((standout) => standout.label)).toEqual(['of the damage', 'of the kills'])
  })

  it('never offers a zero, even after a quiet game', () => {
    const quiet = standoutNumbers(lobby({
      kills: 0, assists: 0, totalDamageDealtToChampions: 0, visionScore: 0, turretTakedowns: 0, totalMinionsKilled: 30,
    }), 'p0')
    expect(quiet).toEqual([{ value: '1.0', label: 'CS a minute', did: 'farmed 1.0 CS a minute' }])
  })

  it('has nothing for someone who was not in the game', () => {
    expect(standoutNumbers(lobby({}), 'stranger')).toEqual([])
  })
})
