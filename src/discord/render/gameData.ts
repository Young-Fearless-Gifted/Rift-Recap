/**
 * Item, rune, summoner spell and champion names and icons, from Data Dragon.
 *
 * Same CDN as the champion portraits (see `champions.ts`): no key, no rate
 * limit, so `/rate` can show a build without breaking "only `/link` and the
 * poller may call Riot". Fetched once per Data Dragon version.
 */
import { z } from 'zod'
import { logger } from '../../logger.ts'
import { dataDragonVersion } from './champions.ts'

const CDN = 'https://ddragon.leagueoflegends.com/cdn'

/** One thing a build can show: its name, its icon, and its emoji name. */
export interface BuildPiece {
  readonly name: string
  readonly iconUrl: string
  /**
   * The app emoji this icon is uploaded as: its name, then a kind and the id,
   * so hovering the icon in Discord says what it is ("InfinityEdge_i3031").
   */
  readonly emojiName: string
  /** Worth an emoji: an item that can end a Summoner's Rift game in an inventory, a keystone or tree, or a classic spell. */
  readonly uploadable: boolean
}

export interface GameData {
  readonly version: string
  readonly items: ReadonlyMap<number, BuildPiece>
  readonly spells: ReadonlyMap<number, BuildPiece>
  /** Rune trees and runes share one id space. */
  readonly runes: ReadonlyMap<number, BuildPiece>
  /** Keyed by Riot's champion id, the `championName` matches store ("MonkeyKing"). */
  readonly champions: ReadonlyMap<string, BuildPiece>
}

const itemFile = z.object({
  data: z.record(
    z.string(),
    z.object({
      name: z.string(),
      gold: z.object({ purchasable: z.boolean() }).optional(),
      maps: z.record(z.string(), z.boolean()).optional(),
      requiredChampion: z.string().optional(),
    }),
  ),
})

const spellFile = z.object({
  data: z.record(
    z.string(),
    z.object({
      key: z.string(),
      name: z.string(),
      modes: z.array(z.string()),
      image: z.object({ full: z.string() }),
    }),
  ),
})

const championFile = z.object({
  data: z.record(
    z.string(),
    z.object({ id: z.string(), key: z.string(), name: z.string(), image: z.object({ full: z.string() }) }),
  ),
})

const runeFile = z.array(
  z.object({
    id: z.number(),
    name: z.string(),
    icon: z.string(),
    slots: z.array(
      z.object({
        runes: z.array(z.object({ id: z.number(), name: z.string(), icon: z.string() })),
      }),
    ),
  }),
)

/** A Discord emoji name: 2–32 letters, digits and underscores. */
export function emojiNameFor(name: string, kind: 'i' | 'r' | 's' | 'c', id: number | string): string {
  const suffix = `_${kind}${id}`
  const base = name.normalize('NFKD').replace(/[^A-Za-z0-9]/g, '') || 'x'
  return base.slice(0, 32 - suffix.length) + suffix
}

async function json(url: string): Promise<unknown> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url} responded ${response.status}`)
  return response.json()
}

/**
 * Whether an item can be in a Summoner's Rift inventory at the end of a game.
 * Buyable items, plus the ones you get rather than buy (Muramana, Seraph's,
 * support quest rewards, elixirs, the Biscuit Data Dragon marks hidden). Not
 * tower buffs, recall (ids below 2002), champion-only items, or the six-digit
 * mode variants.
 */
function inInventory(
  id: number,
  item: { gold?: { purchasable: boolean }; maps?: Record<string, boolean>; requiredChampion?: string },
): boolean {
  if (!item.maps?.['11']) return false
  if (item.gold?.purchasable) return true
  return id >= 2002 && id < 100_000 && !item.requiredChampion
}

let cached: GameData | null = null

/** Everything a build needs for the current patch. Throws if Data Dragon is down. */
export async function gameData(): Promise<GameData> {
  const version = await dataDragonVersion()
  if (cached?.version === version) return cached

  const [items, spells, runes, champions] = await Promise.all([
    json(`${CDN}/${version}/data/en_US/item.json`).then((body) => itemFile.parse(body)),
    json(`${CDN}/${version}/data/en_US/summoner.json`).then((body) => spellFile.parse(body)),
    json(`${CDN}/${version}/data/en_US/runesReforged.json`).then((body) => runeFile.parse(body)),
    json(`${CDN}/${version}/data/en_US/champion.json`).then((body) => championFile.parse(body)),
  ])

  const runeMap = new Map<number, BuildPiece>()
  for (const tree of runes) {
    runeMap.set(tree.id, {
      name: tree.name,
      iconUrl: `${CDN}/img/${tree.icon}`,
      emojiName: emojiNameFor(tree.name, 'r', tree.id),
      uploadable: true,
    })
    // Only the keystone row is shown, so only keystones get an emoji.
    for (const [row, slot] of tree.slots.entries()) {
      for (const rune of slot.runes) {
        runeMap.set(rune.id, {
          name: rune.name,
          iconUrl: `${CDN}/img/${rune.icon}`,
          emojiName: emojiNameFor(rune.name, 'r', rune.id),
          uploadable: row === 0,
        })
      }
    }
  }

  cached = {
    version,
    items: new Map(
      Object.entries(items.data).map(([id, item]) => [
        Number(id),
        {
          name: item.name,
          iconUrl: `${CDN}/${version}/img/item/${id}.png`,
          emojiName: emojiNameFor(item.name, 'i', id),
          uploadable: inInventory(Number(id), item),
        },
      ]),
    ),
    spells: new Map(
      Object.values(spells.data).map((spell) => [
        Number(spell.key),
        {
          name: spell.name,
          iconUrl: `${CDN}/${version}/img/spell/${spell.image.full}`,
          emojiName: emojiNameFor(spell.name, 's', spell.key),
          uploadable: spell.modes.includes('CLASSIC'),
        },
      ]),
    ),
    runes: runeMap,
    champions: new Map(
      Object.values(champions.data).map((champion) => [
        champion.id,
        {
          name: champion.name,
          iconUrl: `${CDN}/${version}/img/champion/${champion.image.full}`,
          emojiName: emojiNameFor(champion.name, 'c', champion.key),
          uploadable: true,
        },
      ]),
    ),
  }
  logger.debug({ version, items: cached.items.size }, 'data dragon game data')
  return cached
}
