export interface RiotId {
  readonly gameName: string
  readonly tagLine: string
}

/**
 * Splits a Riot ID like "fumu#aeri" into its two halves.
 *
 * Game names may contain spaces and "#" is not legal inside one, but we split on
 * the last "#" anyway so a pasted name with a stray character fails loudly here
 * rather than as a confusing 404 from Riot.
 */
export function parseRiotId(input: string): RiotId {
  const trimmed = input.trim()
  const hash = trimmed.lastIndexOf('#')

  if (hash <= 0 || hash === trimmed.length - 1) {
    throw new Error(`Expected a Riot ID like "Name#TAG", got "${input}"`)
  }

  return {
    gameName: trimmed.slice(0, hash),
    tagLine: trimmed.slice(hash + 1),
  }
}
