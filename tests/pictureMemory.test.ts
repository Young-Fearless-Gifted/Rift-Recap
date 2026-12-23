import { describe, expect, it, vi } from 'vitest'
import { PictureMemory } from '../src/discord/render/pictureMemory.ts'

const drawing = (text: string) => vi.fn(async () => Buffer.from(text))

describe('pictures already drawn', () => {
  it('hands the same one back, even while it is still being drawn', async () => {
    const memory = new PictureMemory()
    const draw = drawing('a')
    const [first, second] = await Promise.all([memory.get('k', draw), memory.get('k', draw)])
    expect(first).toBe(second)
    await memory.get('k', draw)
    expect(draw).toHaveBeenCalledTimes(1)
  })

  it('asks again for one that could not be drawn', async () => {
    const memory = new PictureMemory()
    expect(await memory.get('k', async () => null)).toBeNull()
    expect(await memory.get('k', async () => Promise.reject(new Error('down')))).toBeNull()
    expect(await memory.get('k', drawing('a'))).toEqual(Buffer.from('a'))
  })

  it('lets go of the oldest, and of anything an hour old', async () => {
    let now = 0
    const memory = new PictureMemory(2, 1_000, () => now)
    const draw = drawing('a')
    for (const key of ['a', 'b', 'c']) await memory.get(key, draw)
    await memory.get('c', draw)
    expect(draw).toHaveBeenCalledTimes(3)
    await memory.get('a', draw)
    expect(draw).toHaveBeenCalledTimes(4)

    now = 1_000
    await memory.get('a', draw)
    expect(draw).toHaveBeenCalledTimes(5)
  })
})
