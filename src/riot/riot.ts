import { env } from '../env.ts'
import { RiotClient } from './client.ts'

/**
 * The single Riot client. M2 passes the rate limiter in here; until then the
 * only caller is /link, which makes one request per invocation.
 */
export const riot = new RiotClient(env.RIOT_API_KEY)
