/**
 * Riot enforces rate limits per routing value, so each one needs its own pair of
 * windows in the limiter. Account and match endpoints use the regional cluster;
 * league (rank) endpoints use the platform.
 */
export const REGIONAL = 'americas' as const
export const PLATFORM = 'na1' as const

export type RegionalRoute = typeof REGIONAL
export type PlatformRoute = typeof PLATFORM
export type RoutingValue = RegionalRoute | PlatformRoute

export const baseUrl = (routing: RoutingValue): string => `https://${routing}.api.riotgames.com`
