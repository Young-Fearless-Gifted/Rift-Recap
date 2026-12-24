import { afterEach, expect, it, vi } from 'vitest'
import { skinsOf } from '../src/discord/render/skins.ts'

afterEach(() => { vi.unstubAllGlobals() })

const answer = (body: unknown, status = 200) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })))

it('lists the skins that have art, without the recolors', async () => {
  answer({ data: { Ahri: { skins: [
    { num: 0, name: 'default' }, { num: 1, name: 'Dynasty Ahri' }, { num: 8, name: 'Dynasty Ahri (Ruby)', parentSkin: 1 },
  ] } } })
  expect(await skinsOf('1', 'Ahri')).toEqual([{ num: 0, name: 'Classic' }, { num: 1, name: 'Dynasty Ahri' }])
  await skinsOf('1', 'Ahri')
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('offers none when Data Dragon cannot say, and asks again next time', async () => {
  answer({}, 503)
  expect(await skinsOf('1', 'Zed')).toEqual([])
  answer({ data: { Zed: { skins: [{ num: 0, name: 'default' }] } } })
  expect(await skinsOf('1', 'Zed')).toHaveLength(1)
})
