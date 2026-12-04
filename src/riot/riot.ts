import { env } from '../env.ts'
import { RiotClient } from './client.ts'
import { RateLimiter } from './rateLimiter.ts'

/** One limiter for the whole process: it is what keeps us inside Riot's budget. */
export const limiter = new RateLimiter()

export const riot = new RiotClient(env.RIOT_API_KEY, limiter)
