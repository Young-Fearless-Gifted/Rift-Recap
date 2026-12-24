/**
 * The skins a champion has, from Data Dragon: a static CDN with no key and no
 * rate limit. Shared by the bot, for the `/card` menu, and the site, so no
 * logger or environment here.
 */
import { z } from 'zod'
import { championKey } from './tokens.ts'

export interface Skin {
  /** Riot's number for it, which is also what its art is filed under. */
  readonly num: number
  readonly name: string
}

const championFile = z.object({
  data: z.record(
    z.string(),
    z.object({
      skins: z.array(z.object({
        num: z.number(),
        name: z.string(),
        /** Set on a recolor of another skin, which has no art of its own. */
        parentSkin: z.unknown().optional(),
      })),
    }),
  ),
})

const known = new Map<string, readonly Skin[]>()

/** Every skin with art of its own, the first one first. Empty when Data Dragon cannot say. */
export async function skinsOf(version: string, champion: string): Promise<readonly Skin[]> {
  const key = championKey(champion)
  const held = known.get(`${version}|${key}`)
  if (held) return held

  try {
    const response = await fetch(`https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/champion/${key}.json`)
    if (!response.ok) return []
    const skins = Object.values(championFile.parse(await response.json()).data)[0]?.skins ?? []
    const own = skins
      .filter((skin) => skin.parentSkin === undefined)
      .map(({ num, name }) => ({ num, name: num === 0 ? 'Classic' : name }))
    known.set(`${version}|${key}`, own)
    return own
  } catch {
    return []
  }
}
