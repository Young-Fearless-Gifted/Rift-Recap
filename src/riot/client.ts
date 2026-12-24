import { z } from 'zod'
import { PLATFORM, REGIONAL, baseUrl, type RoutingValue } from './routing.ts'
import { leagueEntry, matchIdList, matchTimeline, riotAccount, type LeagueEntry, type MatchTimeline, type RiotAccount } from './schemas.ts'
import type { RateLimiter } from './rateLimiter.ts'

/** The most match ids Riot will return in one request. */
export const MATCH_IDS_PAGE = 100

export interface MatchIdQuery {
  readonly start?: number
  readonly count: number
  readonly since?: Date
}

/** A non-2xx response from Riot, with a hint about the usual cause. */
export class RiotApiError extends Error {
  constructor(
    readonly status: number,
    readonly path: string,
    readonly body: string,
  ) {
    super(`Riot API ${status} on ${path}${RiotApiError.hint(status)}`)
    this.name = 'RiotApiError'
  }

  private static hint(status: number): string {
    switch (status) {
      case 401:
        return ' — key missing or not accepted. Check RIOT_API_KEY.'
      case 403:
        return ' — key rejected or expired. A development key lasts 24 hours; a personal key does not expire.'
      case 404:
        return ' — not found. Check the Riot ID spelling and that the account is on this region.'
      case 429:
        return ' — rate limited.'
      default:
        return status >= 500 ? ' — Riot-side error, safe to retry.' : ''
    }
  }
}

/**
 * Typed wrappers over the Riot endpoints this bot uses. Hand-written on native
 * fetch; every request goes through the limiter first.
 *
 * Only /link and the poller may use this. Slash commands read Postgres.
 */
export class RiotClient {
  constructor(
    private readonly apiKey: string,
    private readonly limiter: RateLimiter,
  ) {}

  private async request(routing: RoutingValue, path: string, timeoutMs?: number): Promise<unknown> {
    await this.limiter.acquire(routing)

    const response = await fetch(`${baseUrl(routing)}${path}`, {
      headers: { 'X-Riot-Token': this.apiKey },
      signal: timeoutMs === undefined ? undefined : AbortSignal.timeout(timeoutMs),
    })

    if (!response.ok) {
      if (response.status === 429) {
        // Honour Riot's own backoff, and pause only this routing value.
        const retryAfter = Number(response.headers.get('retry-after'))
        this.limiter.penalize(routing, Number.isFinite(retryAfter) ? retryAfter : 1)
      }
      const body = await response.text().catch(() => '')
      throw new RiotApiError(response.status, path, body)
    }

    return response.json()
  }

  /** Riot ID -> PUUID. The only identifier anything else keys off. */
  async getAccountByRiotId(gameName: string, tagLine: string): Promise<RiotAccount> {
    const path = `/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`
    return riotAccount.parse(await this.request(REGIONAL, path))
  }

  /**
   * Ranked League match ids, newest first.
   *
   * `type=ranked` covers all three ranked queues in one request, Ranked 5s
   * included (checked against live data 2026-12-21). Used by `/link`, which reads
   * a newcomer's ranked history. Riot returns at most `MATCH_IDS_PAGE` ids per
   * request.
   */
  async getRankedMatchIds(
    puuid: string,
    query: MatchIdQuery,
  ): Promise<string[]> {
    return this.matchIds(puuid, { type: 'ranked' }, query)
  }

  /**
   * Match ids from every mode, newest first. Riot leaves out the modes it keeps
   * private: ARAM: Mayhem is never in the list, and asking for one is a 403.
   */
  async getMatchIds(puuid: string, query: MatchIdQuery): Promise<string[]> {
    return this.matchIds(puuid, {}, query)
  }

  private async matchIds(
    puuid: string,
    filter: Readonly<Record<string, string>>,
    query: MatchIdQuery,
  ): Promise<string[]> {
    const params = new URLSearchParams({
      ...filter,
      start: String(query.start ?? 0),
      count: String(query.count),
    })
    if (query.since) params.set('startTime', String(Math.floor(query.since.getTime() / 1_000)))

    const path = `/lol/match/v5/matches/by-puuid/${encodeURIComponent(puuid)}/ids?${params}`
    return matchIdList.parse(await this.request(REGIONAL, path))
  }

  /**
   * The full match payload, unvalidated. Callers validate the fields they need —
   * M2 stores this whole object in matches.raw so scores can be recomputed later.
   */
  async getMatch(matchId: string): Promise<unknown> {
    return this.request(REGIONAL, `/lol/match/v5/matches/${encodeURIComponent(matchId)}`)
  }

  /** Timestamped frames from a completed League match. */
  async getMatchTimeline(matchId: string): Promise<MatchTimeline> {
    const path = `/lol/match/v5/matches/${encodeURIComponent(matchId)}/timeline`
    return matchTimeline.parse(await this.request(REGIONAL, path, 8_000))
  }

  async getTftMatchIds(_puuid: string, _count: number): Promise<string[]> {
    throw new Error('RiotClient.getTftMatchIds not implemented — TFT is out of scope for now')
  }

  async getTftMatch(_matchId: string): Promise<unknown> {
    throw new Error('RiotClient.getTftMatch not implemented — TFT is out of scope for now')
  }

  /**
   * Every ranked queue this player has entries in.
   *
   * Entries come straight from the PUUID: Riot retired the summoner-id hop, so
   * this is one `na1` call per player, not two. Unknown queues are returned as
   * they are — the caller picks the ones it tracks.
   */
  async getLeagueEntries(puuid: string): Promise<LeagueEntry[]> {
    const path = `/lol/league/v4/entries/by-puuid/${encodeURIComponent(puuid)}`
    return z.array(leagueEntry).parse(await this.request(PLATFORM, path))
  }
}
