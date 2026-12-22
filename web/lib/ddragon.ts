import { championIconUrlAt, championKey } from '../../src/discord/render/tokens.ts'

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

export const splashUrl = (champion: string): string =>
  `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${championKey(champion)}_0.jpg`

/** The tall art, as on a loading screen. */
export const loadingUrl = (champion: string): string =>
  `https://ddragon.leagueoflegends.com/cdn/img/champion/loading/${championKey(champion)}_0.jpg`

/** A square crop of the splash, centred on the champion. */
export const tileUrl = (champion: string): string =>
  `https://ddragon.leagueoflegends.com/cdn/img/champion/tiles/${championKey(champion)}_0.jpg`

/** Riot's key for Wukong is not his name. */
export const championName = (champion: string): string => (champion === 'MonkeyKing' ? 'Wukong' : champion)
