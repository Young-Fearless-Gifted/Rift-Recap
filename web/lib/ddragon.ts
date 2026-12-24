import { championIconUrlAt, championKey } from '../../src/discord/render/tokens.ts'

export { championName } from '../../src/discord/render/tokens.ts'

/** Used when the version list cannot be read: an old portrait beats a missing one. */
const FALLBACK_VERSION = '16.24.1'

/** The current patch on Riot's static asset CDN. No key, no rate limit. */
export async function patch(): Promise<string> {
  try {
    const response = await fetch('https://ddragon.leagueoflegends.com/api/versions.json', {
      next: { revalidate: 86_400 },
    })
    const versions: unknown = response.ok ? await response.json() : null
    const latest: unknown = Array.isArray(versions) ? versions[0] : null
    return typeof latest === 'string' ? latest : FALLBACK_VERSION
  } catch {
    return FALLBACK_VERSION
  }
}

export const portraitUrl = championIconUrlAt

/** `skin` is Riot's number for it. 0 is the art the champion came with. */
const art = (kind: 'splash' | 'tiles', champion: string, skin: number): string => {
  const key = championKey(champion)
  // The one champion whose art is filed under another spelling than its portrait.
  const file = key === 'Fiddlesticks' ? 'FiddleSticks' : key
  return `https://ddragon.leagueoflegends.com/cdn/img/champion/${kind}/${file}_${skin}.jpg`
}

export const splashUrl = (champion: string, skin = 0): string => art('splash', champion, skin)

/**
 * The square art, which is what every card shows. Riot frames each one on the
 * champion's face. The tall loading-screen art has faces anywhere, and cropping
 * it the same way for everyone cut the top off Mordekaiser's head.
 */
export const tileUrl = (champion: string, skin = 0): string => art('tiles', champion, skin)
