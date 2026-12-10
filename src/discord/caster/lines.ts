/**
 * Hype-caster templates. Each event gets several lines, picked at random so
 * posts don't repeat.
 *
 * Every line is positive. There is no line that mocks a score, a death count or
 * a loss — Riot's policy bans shaming players on any performance metric, and a
 * losing squad gets encouragement rather than a punchline.
 *
 * Placeholders: {name} {champ} {kda} {score} {duo} {record} {lineup}
 *               {kills} {rank} {queue} {value} {label}
 */
export type LineEvent =
  | 'MVP'
  | 'WIN'
  | 'LOSS'
  | 'FULL_SQUAD_WIN'
  | 'FULL_SQUAD_LOSS'
  | 'DUO_CROWN'
  | 'BEST_FIVE'
  | 'STACK_LINEUP'
  | 'PENTAKILL'
  | 'QUADRAKILL'
  | 'RANK_UP'
  | 'RECORD'
  | 'MILESTONE'
  | 'CARRY'
  | 'WEEKLY'

export const LINES: Record<LineEvent, readonly string[]> = {
  MVP: [
    '{name} takes MVP. {kda} on {champ} — absolutely cooking.',
    'Nobody touched {name} tonight. {kda} on {champ}, {score} out of 10.',
    '{champ} belonged to {name}. {kda} and the highest score on the squad.',
    'MVP goes to {name}, and it was not close. {kda} on {champ}.',
    '{name} put the team on their back. {score} out of 10 on {champ}.',
  ],
  WIN: [
    'Squad takes it. Clean work.',
    'That is how it is drawn up. Win for the squad.',
    'Another one in the bag.',
    'The squad ran it and the squad got it.',
    'Game, squad. On to the next.',
  ],
  LOSS: [
    'Did not fall their way this time. The squad kept swinging.',
    'Close one. They will get the next.',
    'Tough game, plenty to build on.',
    'Not this one — but the squad showed up.',
    'They go again. That is what the squad does.',
  ],
  FULL_SQUAD_WIN: [
    'FIVE STACK. Nobody was beating this lineup tonight.',
    'Full squad, full send, full win.',
    'All five, all together, all over it.',
    'The whole roster showed up and the whole roster delivered.',
  ],
  FULL_SQUAD_LOSS: [
    'All five out there. It did not land, but what a lineup.',
    'Full squad ran it. They will run it again.',
    'Five stack takes this one on the chin and comes right back.',
    'The whole crew was in it together. Next one is theirs.',
  ],
  DUO_CROWN: [
    '{duo} are the best duo in this server. {record} together.',
    'Best duo in the building: {duo}, {record} when they queue up.',
    'Nobody pairs up like {duo}. {record} together and counting.',
    '{duo} have the chemistry. {record} side by side.',
  ],
  /*
   * The names are printed on the line directly above these, so a line that
   * lists them again is the template reading itself out loud — which is what
   * "When it is a, b, c, d, e, it is 3W 4L. That is the Best Five." was.
   * Say the one thing worth knowing instead.
   */
  BEST_FIVE: [
    'This is the lineup. {record} when all five are on the map.',
    'Nobody has an answer for this five. {record} together.',
    '{record} with this group on one team. That is the Best Five.',
    'When these five queue up, it is {record}. Good luck.',
  ],
  /* Same five, no crown: they play together most but have not earned it yet. */
  STACK_LINEUP: [
    'The five that keep showing up together. {record} so far.',
    'This is the group most nights — {record} and still writing it.',
    'Most-played five in the server. {record} together.',
  ],
  PENTAKILL: [
    'PENTAKILL. {name} on {champ} — all five, one at a time.',
    '{name} just took the whole team. PENTAKILL on {champ}.',
    'FIVE. {name} on {champ} and nobody was left standing.',
    'Count them. {name} with a PENTAKILL on {champ}.',
  ],
  QUADRAKILL: [
    'QUADRAKILL for {name} on {champ}. So close to all five.',
    '{name} goes four deep on {champ}. QUADRAKILL.',
    'Four down to {name} on {champ}. What a sequence.',
    'QUADRAKILL. {name} was not sharing on {champ}.',
  ],
  RANK_UP: [
    'RANK UP. {name} is {rank} in {queue}. Straight up the ladder.',
    '{name} just hit {rank} in {queue}. Earned.',
    'New peak for {name}: {rank} in {queue}.',
    'Promotion for {name} — {rank} in {queue}. Keep it rolling.',
  ],
  RECORD: [
    'NEW SERVER RECORD. {name}: {value} — {label}.',
    'Into the record books. {name} sets {label} at {value}.',
    '{label} belongs to {name} now. {value}.',
    'Record broken. {name} with {value} for {label}.',
  ],
  MILESTONE: [
    '{name} just reached {label}. That is a milestone.',
    'Milestone unlocked: {name}, {label}.',
    'Put it on the board — {name} hits {label}.',
    'That is {label} for {name}. One for the history books.',
  ],
  CARRY: [
    '{name} carried the night — {score} average across the session.',
    'Carry of the Night goes to {name}. {score} average.',
    'Nobody was steadier than {name} tonight. {score} average.',
    '{name} set the tone all night long. {score} average.',
  ],
  WEEKLY: [
    'That is the week. Here is who ran it.',
    'Week in the books. The awards go to:',
    'Seven days, plenty of highlights. Here is how it shook out.',
    'Awards time. This is the week that was.',
  ],
}

export function pick<T>(lines: readonly T[]): T {
  const line = lines[Math.floor(Math.random() * lines.length)]
  if (line === undefined) throw new Error('pick() called with an empty template list')
  return line
}

export function fill(template: string, vars: Readonly<Record<string, string>>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => vars[key] ?? whole)
}

/** Pick a line for this event and fill it in. */
export function casterLine(event: LineEvent, vars: Readonly<Record<string, string>> = {}): string {
  return fill(pick(LINES[event]), vars)
}
