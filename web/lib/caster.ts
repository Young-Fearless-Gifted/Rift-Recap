import type { Board } from './board.ts'
import { championName } from './ddragon.ts'

/** Close enough to a milestone to be worth saying out loud. */
const NEARLY = 3

/**
 * What the jester says, one line at a time. Every line is a fact off the page,
 * and like everything else the bot says, it is about someone doing well.
 */
export function casterLines(board: Board): string[] {
  const lines: string[] = []
  const { spotlight, records, players, duos, goal } = board

  if (spotlight) {
    lines.push(`Game of the week goes to ${spotlight.player}: ${spotlight.score} on ${championName(spotlight.champion)}.`)
  }

  const left = goal.target - goal.wins
  if (left > 0 && left <= NEARLY) lines.push(`${left} more win${left === 1 ? '' : 's'} together and the weekly goal is done.`)

  for (const player of players) {
    const [nearest] = player.next.filter((rung) => rung.need - rung.have <= NEARLY && rung.have > 0)
    if (nearest) lines.push(`${player.name} needs ${nearest.need - nearest.have} more for the “${nearest.label}” milestone.`)
  }

  const most = [...players].sort((a, b) => b.records.length - a.records.length)[0]
  if (most && most.records.length > 1) {
    lines.push(`${most.name} holds ${most.records.length} server records. Go take one.`)
  }

  for (const { label, held } of records) {
    if (held?.champion) lines.push(`${label}: ${held.value}, by ${held.player} on ${championName(held.champion)}. Beat it and I’ll announce it.`)
  }

  const best = duos.find((duo) => duo.crowned)
  if (best) lines.push(`${best.players.join(' and ')} wear the duo crown with ${best.wins} wins together.`)

  lines.push('Play a ranked game. I’ll be watching for the result.')
  return lines
}
