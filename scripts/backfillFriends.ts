/**
 * Add the games friends played together before the bot kept them, as far back
 * as Riot's lists go: Swiftplay, ARAM and the rest. Posts nothing.
 *
 * That is every mode, and most of what it finds are normal drafts. A list does
 * not say which mode a game was, so there is no telling before it is fetched.
 *
 * Only a game two linked players share is ever fetched, and one that is stored
 * already costs no request, so it is safe to run again.
 */
import { prisma } from '../src/db.ts'
import { logger } from '../src/logger.ts'
import { importGame } from '../src/matches/ingest.ts'
import { readAllPages } from '../src/matches/recovery.ts'
import { MIN_SQUAD_SIZE } from '../src/matches/squad.ts'
import { MATCH_IDS_PAGE } from '../src/riot/client.ts'
import { riot } from '../src/riot/riot.ts'

const members = await prisma.guildMember.findMany({ distinct: ['puuid'], select: { puuid: true } })
const players = new Map<string, number>()
for (const { puuid } of members) {
  const ids = await readAllPages((start) => riot.getMatchIds(puuid, { start, count: MATCH_IDS_PAGE }), MATCH_IDS_PAGE)
  for (const id of ids) players.set(id, (players.get(id) ?? 0) + 1)
}

const shared = [...players].filter(([, count]) => count >= MIN_SQUAD_SIZE).map(([id]) => id)
const stored = await prisma.match.findMany({ where: { matchId: { in: shared } }, select: { matchId: true } })
const missing = new Set(shared)
for (const { matchId } of stored) missing.delete(matchId)
logger.info({ shared: shared.length, missing: missing.size }, 'games friends were in together')

let added = 0
// Riot counts its games up, so this is oldest first.
for (const matchId of [...missing].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))) {
  try {
    if (await importGame(matchId)) added += 1
  } catch (error) {
    logger.warn({ error, matchId }, 'game skipped; run this again to retry it')
  }
}
logger.info({ added }, 'games added; nothing was posted')
await prisma.$disconnect()
