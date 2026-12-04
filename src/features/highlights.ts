/**
 * Instant alerts, posted as their own message right after the game. All positive.
 *
 * A pentakill or quadrakill is read straight off the participant row; a rank-up
 * comes from `rank.ts`. There is no alert for anything going badly — the type
 * below has no member that could carry one.
 */
import { prisma } from '../db.ts'
import type { MatchSummary } from '../riot/schemas.ts'
import { multiKillOf, rankLabel, type MultiKill } from './alertRules.ts'
import type { Promotion } from './rank.ts'

export type HighlightKey =
  | 'PENTAKILL'
  | 'QUADRAKILL'
  | 'RANK_UP'
  | 'TFT_FIRST'
  | 'TFT_LOBBY_CHAMPION'

export interface MultiKillHighlight {
  readonly kind: 'MULTI_KILL'
  readonly key: MultiKill
  readonly puuid: string
  readonly gameName: string
  readonly champion: string
  readonly kills: number
}

export interface RankUpHighlight {
  readonly kind: 'RANK_UP'
  readonly key: 'RANK_UP'
  readonly puuid: string
  readonly gameName: string
  readonly queue: string
  readonly from: string
  readonly to: string
  readonly lp: number
}

export type Highlight = MultiKillHighlight | RankUpHighlight

/** Display names for the linked players involved in an alert. */
async function namesOf(puuids: readonly string[]): Promise<ReadonlyMap<string, string>> {
  if (puuids.length === 0) return new Map()

  const players = await prisma.player.findMany({
    where: { puuid: { in: [...puuids] } },
    select: { puuid: true, gameName: true },
  })
  return new Map(players.map((player) => [player.puuid, player.gameName]))
}

/** Pentas and quadras by the given linked players in this match. */
export async function multiKillHighlights(
  match: MatchSummary,
  puuids: readonly string[],
): Promise<MultiKillHighlight[]> {
  const tracked = new Set(puuids)
  const scored = match.info.participants.filter((participant) => tracked.has(participant.puuid))

  const hits = scored.flatMap((participant) => {
    const key = multiKillOf(participant)
    return key === null ? [] : [{ participant, key }]
  })
  if (hits.length === 0) return []

  const names = await namesOf(hits.map((hit) => hit.participant.puuid))

  return hits.map(({ participant, key }) => ({
    kind: 'MULTI_KILL' as const,
    key,
    puuid: participant.puuid,
    gameName: names.get(participant.puuid) ?? 'Someone',
    champion: participant.championName,
    kills: participant.kills,
  }))
}

/** Turn promotions from `refreshRank` into postable alerts. */
export async function rankUpHighlights(
  promotions: readonly Promotion[],
): Promise<RankUpHighlight[]> {
  if (promotions.length === 0) return []

  const names = await namesOf(promotions.map((promotion) => promotion.puuid))

  return promotions.map((promotion) => ({
    kind: 'RANK_UP' as const,
    key: 'RANK_UP' as const,
    puuid: promotion.puuid,
    gameName: names.get(promotion.puuid) ?? 'Someone',
    queue: promotion.queue,
    from: rankLabel(promotion.from),
    to: rankLabel(promotion.to),
    lp: promotion.lp,
  }))
}

/** TFT is out of scope for now — see the build plan in CLAUDE.md. */
export async function tftHighlights(_matchId: string): Promise<Highlight[]> {
  throw new Error('tftHighlights not implemented — TFT is out of scope for now')
}
