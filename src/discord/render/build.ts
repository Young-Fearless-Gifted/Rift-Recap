/**
 * A player's build — keystone, secondary tree, summoner spells, items — as the
 * lines `/rate` shows. Drawn as the app's own emoji when they have been
 * uploaded (`npm run emoji:sync`), and as names for anything that has not.
 */
import { appEmojis } from '../emoji.ts'
import { logger } from '../../logger.ts'
import type { MatchParticipant } from '../../riot/schemas.ts'
import { gameData, type BuildPiece, type GameData } from './gameData.ts'

export interface BuildIds {
  readonly keystone?: number
  readonly secondaryTree?: number
  readonly spells: readonly number[]
  /** Slots 0–5 in order, empty slots dropped. */
  readonly items: readonly number[]
  readonly trinket?: number
}

/** The build ids from one participant. Riot sends 0 for an empty slot. */
export function buildIdsOf(participant: MatchParticipant): BuildIds {
  const present = (id: number | undefined): id is number => id !== undefined && id > 0
  const keystone = participant.perks?.styles[0]?.selections[0]?.perk
  const secondaryTree = participant.perks?.styles[1]?.style
  const trinket = participant.item6
  return {
    ...(present(keystone) ? { keystone } : {}),
    ...(present(secondaryTree) ? { secondaryTree } : {}),
    spells: [participant.summoner1Id, participant.summoner2Id].filter(present),
    items: [
      participant.item0, participant.item1, participant.item2,
      participant.item3, participant.item4, participant.item5,
    ].filter(present),
    ...(present(trinket) ? { trinket } : {}),
  }
}

/**
 * The build as one text block, or null when there is nothing to show.
 *
 * A row is all icons or all names, never a mix: a half-iconed item row reads
 * as broken. Pure, so it is tested without Data Dragon or Discord.
 */
export function buildText(
  build: BuildIds,
  data: Pick<GameData, 'items' | 'spells' | 'runes'>,
  emojis: ReadonlyMap<string, string>,
): string | null {
  const icon = (piece: BuildPiece | undefined): string | undefined =>
    piece ? emojis.get(piece.emojiName) : undefined
  const row = (pieces: readonly BuildPiece[], separator: string): string | null => {
    if (pieces.length === 0) return null
    const icons = pieces.map(icon)
    return icons.every((value) => value !== undefined)
      ? icons.join(' ')
      : pieces.map((piece) => piece.name).join(separator)
  }
  const known = <T,>(value: T | undefined): value is T => value !== undefined

  const keystone = build.keystone === undefined ? undefined : data.runes.get(build.keystone)
  const tree = build.secondaryTree === undefined ? undefined : data.runes.get(build.secondaryTree)
  const spells = build.spells.map((id) => data.spells.get(id)).filter(known)
  const items = [...build.items, ...(build.trinket ? [build.trinket] : [])]
    .map((id) => data.items.get(id))
    .filter(known)

  const runes = [
    keystone ? `${icon(keystone) ?? ''} **${keystone.name}**`.trim() : null,
    tree ? `${icon(tree) ?? ''} ${tree.name}`.trim() : null,
    row(spells, ' + '),
  ].filter((part) => part !== null)

  const lines = [runes.length > 0 ? runes.join(' · ') : null, row(items, ' · ')].filter(
    (line) => line !== null,
  )
  return lines.length > 0 ? ['**Build**', ...lines].join('\n') : null
}

/** The build, ready to print. Null when Data Dragon is unreachable. */
export async function describeBuild(build: BuildIds): Promise<string | null> {
  try {
    const [data, emojis] = await Promise.all([gameData(), appEmojis()])
    return buildText(build, data, emojis)
  } catch (error) {
    logger.warn({ error }, 'build unavailable')
    return null
  }
}
