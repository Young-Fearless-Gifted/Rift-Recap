import { describe, expect, it } from 'vitest'
import {
  HISTORY_OVERLAP_MS,
  historySince,
  pendingGames,
  readAllPages,
} from '../src/matches/recovery.ts'

describe('where a poll starts reading', () => {
  const linked = new Date('2026-12-04T05:13:00Z')
  const checked = new Date('2026-12-10T20:00:00Z')

  it('reads from the last complete check, however long ago that was', () => {
    const since = historySince({ historyCheckedAt: checked, createdAt: linked })
    expect(since.getTime()).toBe(checked.getTime() - HISTORY_OVERLAP_MS)
  })

  it('reads from the day they linked when nothing has been checked yet', () => {
    const since = historySince({ historyCheckedAt: null, createdAt: linked })
    expect(since.getTime()).toBe(linked.getTime() - HISTORY_OVERLAP_MS)
  })
})

describe('reading every page', () => {
  /** Riot's match list: newest first, sliced by start. */
  const riot = (ids: readonly string[], size: number) => {
    const starts: number[] = []
    return {
      starts,
      fetchPage: async (start: number) => {
        starts.push(start)
        return ids.slice(start, start + size)
      },
    }
  }
  const ids = (count: number) => Array.from({ length: count }, (_, i) => `NA1_${count - i}`)

  it('costs one request when nothing needs a second page', async () => {
    const list = riot(ids(3), 100)
    expect(await readAllPages(list.fetchPage, 100)).toHaveLength(3)
    expect(list.starts).toEqual([0])
  })

  it('keeps going until the list runs out', async () => {
    const list = riot(ids(250), 100)
    expect(await readAllPages(list.fetchPage, 100)).toEqual(ids(250))
    expect(list.starts).toEqual([0, 100, 200])
  })

  it('stops after a full last page', async () => {
    const list = riot(ids(200), 100)
    expect(await readAllPages(list.fetchPage, 100)).toHaveLength(200)
    expect(list.starts).toEqual([0, 100, 200])
  })

  it('returns an id once when a new game shifts the pages mid-read', async () => {
    const pages: Record<number, string[]> = { 0: ['d', 'c'], 2: ['c', 'b'], 4: ['a'] }
    expect(await readAllPages(async (start) => pages[start] ?? [], 2)).toEqual(['d', 'c', 'b', 'a'])
  })
})

describe('which games still need work', () => {
  const game = (matchId: string, scored: boolean, durationS = 1_800) => ({
    matchId,
    scored,
    durationS,
  })

  it('finds a game past the fifth, which a five-game window lost', () => {
    const newestFirst = ['g8', 'g7', 'g6', 'g5', 'g4', 'g3', 'g2', 'g1']
    const pending = pendingGames(newestFirst, [game('g1', true), game('g8', true)])
    expect(pending.map((entry) => entry.matchId)).toEqual(['g2', 'g3', 'g4', 'g5', 'g6', 'g7'])
  })

  it('processes oldest first', () => {
    expect(pendingGames(['new', 'old'], []).map((entry) => entry.matchId)).toEqual(['old', 'new'])
  })

  it('leaves a finished game alone', () => {
    expect(pendingGames(['g1'], [game('g1', true)])).toEqual([])
  })

  it('scores a game that was stored through a friend, without fetching it again', () => {
    expect(pendingGames(['g1'], [game('g1', false)])).toEqual([{ matchId: 'g1', isStored: true }])
  })

  it('does not mistake a remake for an unscored game', () => {
    expect(pendingGames(['g1'], [game('g1', false, 144)])).toEqual([])
  })
})
