import { RiotApiError, RiotClient } from '../src/riot/client.ts'
import { RateLimiter } from '../src/riot/rateLimiter.ts'
import { parseRiotId } from '../src/riot/riotId.ts'
import { matchSummary } from '../src/riot/schemas.ts'

/**
 * M0 — the smoke test. Resolves a Riot ID to a PUUID and prints the last few
 * League games. No database, no Discord, no rate limiter.
 *
 *   npm run riot:check -- "Name#TAG"
 *
 * Reads RIOT_API_KEY straight from the environment rather than src/env.ts, so it
 * runs before a Discord app or a database exists.
 */
const MATCH_COUNT = 5

function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`
}

async function main(): Promise<void> {
  const apiKey = process.env.RIOT_API_KEY
  if (!apiKey) {
    console.error('RIOT_API_KEY is not set. Copy .env.example to .env and paste your key in.')
    process.exit(1)
  }

  const argument = process.argv[2]
  if (!argument) {
    console.error('Usage: npm run riot:check -- "Name#TAG"')
    process.exit(1)
  }

  const { gameName, tagLine } = parseRiotId(argument)
  const client = new RiotClient(apiKey, new RateLimiter())

  const account = await client.getAccountByRiotId(gameName, tagLine)
  console.log(`${account.gameName}#${account.tagLine}`)
  console.log(`PUUID  ${account.puuid}\n`)

  const matchIds = await client.getRankedMatchIds(account.puuid, { count: MATCH_COUNT })
  if (matchIds.length === 0) {
    console.log('No recent ranked League matches on this account.')
    return
  }

  for (const matchId of matchIds) {
    const match = matchSummary.parse(await client.getMatch(matchId))
    const me = match.info.participants.find((participant) => participant.puuid === account.puuid)

    if (!me) {
      console.log(`${matchId}  — this account is not among the participants?`)
      continue
    }

    const kda = `${me.kills}/${me.deaths}/${me.assists}`
    const result = me.win ? 'WIN ' : 'LOSS'
    console.log(
      `${me.championName.padEnd(13)}${kda.padEnd(10)}${result}  ` +
        `${formatDuration(match.info.gameDuration).padStart(6)}  queue ${match.info.queueId}`,
    )
  }
}

main().catch((error: unknown) => {
  if (error instanceof RiotApiError) {
    console.error(error.message)
  } else if (error instanceof Error) {
    console.error(error.message)
  } else {
    console.error(error)
  }
  process.exit(1)
})
