import type { LeagueEntry, RiotAccount } from './schemas.ts'
import type { RateLimiter } from './rateLimiter.ts'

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

  async getAccountByRiotId(_gameName: string, _tagLine: string): Promise<RiotAccount> {
    throw new Error('RiotClient.getAccountByRiotId not implemented — M0')
  }

  async getMatchIds(_puuid: string, _count: number): Promise<string[]> {
    throw new Error('RiotClient.getMatchIds not implemented — M0')
  }

  async getMatch(_matchId: string): Promise<unknown> {
    throw new Error('RiotClient.getMatch not implemented — M2')
  }

  async getTftMatchIds(_puuid: string, _count: number): Promise<string[]> {
    throw new Error('RiotClient.getTftMatchIds not implemented — M2')
  }

  async getTftMatch(_matchId: string): Promise<unknown> {
    throw new Error('RiotClient.getTftMatch not implemented — M2')
  }

  async getLeagueEntries(_puuid: string): Promise<LeagueEntry[]> {
    throw new Error('RiotClient.getLeagueEntries not implemented — M2')
  }
}
