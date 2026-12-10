/**
 * Champion portraits, from Data Dragon.
 *
 * Data Dragon is Riot's *static asset CDN*, not the rate-limited game API: it
 * takes no API key, counts against no budget, and serves the same bytes to
 * everyone. So "only `/link` and the poller may call Riot" does not reach here
 * — nothing in this file can exhaust the key. The version lookup runs at most
 * once a day.
 *
 * Portraits themselves are never fetched: the URL goes into the message and
 * Discord loads it.
 */
import { z } from 'zod'
import { logger } from '../../logger.ts'
import { championIconUrlAt, championKey } from './tokens.ts'

// Re-exported so callers have one import for champion art.
export { championIconUrlAt, championKey } from './tokens.ts'

/**
 * Used until the live version list answers, and for ever if it never does. A
 * portrait from an old patch is a slightly stale picture; a failed render is a
 * missing post, so staleness wins.
 */
const FALLBACK_VERSION = '16.24.1'

const VERSIONS_URL = 'https://ddragon.leagueoflegends.com/api/versions.json'
const REFRESH_MS = 24 * 60 * 60 * 1_000

const versionList = z.array(z.string()).nonempty()

let cachedVersion = FALLBACK_VERSION
let fetchedAt = 0

/** The patch Data Dragon is serving, refreshed at most once a day. */
export async function dataDragonVersion(): Promise<string> {
  if (Date.now() - fetchedAt < REFRESH_MS) return cachedVersion

  try {
    const response = await fetch(VERSIONS_URL)
    if (!response.ok) throw new Error(`versions.json responded ${response.status}`)

    // Riot lists newest first. Guarded rather than asserted: an empty list is
    // a shape change, and a stale version is a better answer than a throw.
    const latest = versionList.parse(await response.json()).at(0)
    if (latest !== undefined) cachedVersion = latest
    fetchedAt = Date.now()
    logger.debug({ version: cachedVersion }, 'data dragon version')
  } catch (error) {
    // Keep whatever we had. A stale portrait beats a dropped report.
    fetchedAt = Date.now()
    logger.warn({ error, version: cachedVersion }, 'data dragon version lookup failed')
  }

  return cachedVersion
}

/** Square portrait URL. Discord fetches this itself for embeds and containers. */
export async function championIconUrl(championName: string): Promise<string> {
  return championIconUrlAt(await dataDragonVersion(), championName)
}
