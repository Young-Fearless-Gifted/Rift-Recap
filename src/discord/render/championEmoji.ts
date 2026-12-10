/**
 * Champions as small inline icons: the app emoji `npm run emoji:sync`
 * uploads, followed by the champion's name. A champion with no emoji, or no
 * Data Dragon at all, is just its name, so a card never loses the line.
 */
import { appEmojis } from '../emoji.ts'
import { logger } from '../../logger.ts'
import { gameData } from './gameData.ts'

/** "<:Graves_c104:…> Graves" for each champion, in order. */
export async function championTags(champions: readonly string[]): Promise<string[]> {
  const fallback = champions.map((champion) => (champion === 'MonkeyKing' ? 'Wukong' : champion))
  if (champions.length === 0) return []

  try {
    const [data, emojis] = await Promise.all([gameData(), appEmojis()])
    return champions.map((champion, index) => {
      const piece = data.champions.get(champion)
      const icon = piece ? emojis.get(piece.emojiName) : undefined
      const name = piece?.name ?? fallback[index]!
      return icon ? `${icon} ${name}` : name
    })
  } catch (error) {
    logger.warn({ error }, 'champion icons unavailable; showing names')
    return fallback
  }
}
