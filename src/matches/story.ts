/**
 * How a game went, told from one side: who was ahead, how far behind they
 * were, and the one line worth saying about it.
 *
 * Pure: no database, no Discord. The facts come from the timeline, kept small
 * enough to store (`gameStory` in `riot/schemas.ts`). Nothing here has words
 * for a collapse. A game that went badly gets the best true thing about it, or
 * nothing at all.
 */
import { duration, ordinal } from '../discord/render/tokens.ts'
import { sideOf, type GameStory, type MatchSummary, type MatchTimeline } from '../riot/schemas.ts'

/** What to keep of a timeline. Undefined when it is for another game or has nothing in it. */
export function storyOf(match: MatchSummary, timeline: MatchTimeline): GameStory | undefined {
  if (timeline.metadata.matchId !== match.metadata.matchId || timeline.info.frames.length === 0) return undefined

  const { participants } = match.info
  const place = new Map(participants.map((player, index) => [player.puuid, index + 1]))
  // Riot numbers players in the same order nearly always. The puuid is what makes sure.
  const numberOf = new Map(timeline.info.participants.map((p) => [p.participantId, place.get(p.puuid) ?? 0]))
  const idOf = new Map([...numberOf].map(([id, number]) => [number, String(id)]))
  const player = (id: number | undefined): number => numberOf.get(id ?? 0) ?? 0
  const second = (timestamp: number): number => Math.round(timestamp / 1_000)

  const events = timeline.info.frames.flatMap((frame) => frame.events ?? [])
  return {
    gold: timeline.info.frames.map((frame) =>
      participants.map((_, index) => frame.participantFrames[idOf.get(index + 1) ?? '']?.totalGold ?? 0),
    ),
    kills: events.flatMap((event) =>
      event.type === 'CHAMPION_KILL'
        ? [[
            second(event.timestamp), player(event.killerId), player(event.victimId),
            (event.assistingParticipantIds ?? []).map(player),
            Math.round(event.position?.x ?? 0), Math.round(event.position?.y ?? 0), event.shutdownBounty ?? 0,
          ] as GameStory['kills'][number]]
        : [],
    ),
    taken: events.flatMap((event): GameStory['taken'] => {
      const by = player(event.killerId)
      const side = participants[by - 1]?.teamId
      if (event.type === 'ELITE_MONSTER_KILL') {
        const what = event.monsterSubType === 'ELDER_DRAGON' ? 'ELDER' : (event.monsterType ?? 'MONSTER')
        return [[second(event.timestamp), what, by, event.killerTeamId ?? side ?? 0]]
      }
      if (event.type !== 'BUILDING_KILL') return []
      const what = event.buildingType === 'INHIBITOR_BUILDING' ? 'INHIBITOR' : 'TOWER'
      // Riot names the side that lost it.
      return [[second(event.timestamp), what, by, event.teamId === 100 ? 200 : 100]]
    }),
  }
}

interface Behind {
  readonly kills: number
  readonly gold: number
  readonly second: number
}

export interface SideStory {
  readonly win: boolean
  /** Their gold lead at each minute, below zero while they were behind. */
  readonly lead: readonly number[]
  /** The deepest hole they were in, or null when it was never worth the word. */
  readonly hole: Behind | null
  /** The one line worth saying. Null for a game with nothing out of the ordinary. */
  readonly line: string | null
  /** How good a story that is, for picking one out of a whole night. */
  readonly weight: number
}

/** Far enough behind that winning from there is a story. */
const HOLE_KILLS = 8
const HOLE_GOLD = 5_000

const thousands = (gold: number): string => (Math.round(gold / 100) * 100).toLocaleString('en-US')

type Run = { readonly length: number; readonly from: number }

interface Read {
  readonly lead: readonly number[]
  /** The most kills they were behind by, when, and how many kills had been scored by then. */
  readonly worst: { readonly by: number; readonly at: number; readonly scored: number }
  /** The minute they were furthest behind in gold. */
  readonly lowest: number
  /** Their longest run of kills with none given back. */
  readonly run: Run
  readonly kills: readonly { readonly at: number; readonly ours: boolean }[]
}

/** Null without a stored story, and in Arena, where eight sides leave no lead to follow. */
function read({ riftRecapStory: story, info }: MatchSummary, side: number): Read | null {
  if (!story || story.gold.length === 0 || new Set(info.participants.map(sideOf)).size !== 2) return null
  const ours = info.participants.map((player) => sideOf(player) === side)
  const lead = story.gold.map((row) => row.reduce((sum, gold, n) => sum + (ours[n] ? gold : -gold), 0))
  const kills = story.kills.map(([at, , victim]) => ({ at, ours: ours[victim - 1] === false }))

  let ahead = 0
  let worst = { by: 0, at: 0, scored: 0 }
  let run: Run = { length: 0, from: 0 }
  let longest = run
  for (const [index, kill] of kills.entries()) {
    ahead += kill.ours ? 1 : -1
    if (-ahead > worst.by) worst = { by: -ahead, at: kill.at, scored: index + 1 }
    run = kill.ours ? { length: run.length + 1, from: run.length === 0 ? kill.at : run.from } : { length: 0, from: 0 }
    if (run.length > longest.length) longest = run
  }
  return {
    lead, worst, kills, run: longest,
    lowest: lead.reduce((low, gold, minute) => (gold < lead[low]! ? minute : low), 0),
  }
}

const wonBy = (match: MatchSummary, side: number): boolean =>
  match.info.participants.find((player) => sideOf(player) === side)?.win ?? false

/**
 * How far behind a side was at its worst in a game it went on to win. Null when
 * it did not win. Without a stored story there is only Riot's count of the kills.
 */
export function climbedFrom(match: MatchSummary, side: number): { readonly kills: number; readonly gold: number } | null {
  if (!wonBy(match, side)) return null
  const told = read(match, side)
  if (told) return { kills: told.worst.by, gold: Math.max(0, -told.lead[told.lowest]!) }
  const deficits = match.info.participants
    .filter((player) => sideOf(player) === side)
    .map((player) => player.challenges?.maxKillDeficit ?? 0)
  return { kills: Math.max(0, ...deficits), gold: 0 }
}

/**
 * The game as one side saw it. `who` starts the line: "They", or "fumu’s team"
 * when only one friend was in it.
 */
export function sideStory(match: MatchSummary, side: number, who = 'They'): SideStory | null {
  const told = read(match, side)
  if (!told) return null
  const { lead, worst, lowest, run, kills } = told
  const win = wonBy(match, side)

  // The kill count is the better story when there is one, so the gold is read at the same moment.
  const goldAt = lead[Math.min(lead.length - 1, Math.round(worst.at / 60))] ?? 0
  const hole: Behind | null =
    worst.by >= HOLE_KILLS
      ? { kills: worst.by, gold: Math.max(0, -goldAt), second: worst.at }
      : -lead[lowest]! >= HOLE_GOLD
        ? { kills: 0, gold: -lead[lowest]!, second: lowest * 60 }
        : null

  const after = kills.slice(worst.scored)
  const minutes = Math.round(match.info.gameDuration / 60)
  const objectives = objectivesTaken(
    match.riftRecapStory!.taken.filter((entry) => entry[3] === side).map((entry) => entry[1]),
  )
  const [weight, line] = (win
    ? wonLine({ hole, taken: after.filter((kill) => kill.ours).length, left: after.length, lead, run, minutes, objectives })
    : keptLine({ lead, lowest, run, minutes, objectives })) ?? [0, null]
  return { win, lead, hole, line: line && `${who} ${line}`, weight }
}

type Told = readonly [weight: number, line: string]

/** "3 dragons and a Baron", or null when there were too few to mention. */
function objectivesTaken(what: readonly string[]): string | null {
  const dragons = what.filter((name) => name === 'DRAGON' || name === 'ELDER').length
  const barons = what.filter((name) => name === 'BARON_NASHOR').length
  if (dragons < 3 && barons === 0) return null
  const some = (n: number, word: string): string | null =>
    n === 0 ? null : n === 1 ? `a ${word}` : `${n} ${word}s`
  return [some(dragons, 'dragon'), some(barons, 'Baron')].filter(Boolean).join(' and ')
}

function wonLine({ hole, taken, left, lead, run, minutes, objectives }: {
  readonly hole: Behind | null
  readonly taken: number
  readonly left: number
  readonly lead: readonly number[]
  readonly run: Run
  readonly minutes: number
  readonly objectives: string | null
}): Told | null {
  if (hole) {
    const down = [hole.kills > 0 ? `${hole.kills} kills` : null, hole.gold >= 1_000 ? `${thousands(hole.gold)} gold` : null]
      .filter(Boolean).join(' and ')
    const finish = hole.kills > 0 && left >= 6 && taken / left >= 0.65 ? `, taking ${taken} of the last ${left} kills` : ''
    return [100 + hole.kills + hole.gold / 1_000, `came back from ${down} down at ${Math.round(hole.second / 60)} minutes${finish}.`]
  }
  const final = lead.at(-1) ?? 0
  if (minutes <= 24 && final >= 8_000) return [70, `ended it in ${minutes} minutes, ${thousands(final)} gold ahead.`]
  if (run.length >= 8) return [50 + run.length, `took ${run.length} kills in a row from ${duration(run.from)}.`]
  const behindUntil = lead.findLastIndex((gold) => gold < 0) + 1
  if (behindUntil <= 5) return [40, `led in gold from the ${ordinal(Math.max(1, behindUntil))} minute to the last.`]
  if (minutes >= 40) return [30, `won it in ${minutes} minutes.`]
  return objectives === null ? null : [10, `took ${objectives}.`]
}

/**
 * For a game that was not won: the best true thing about it. It never says they
 * were ahead, because everyone reads that as having thrown it away.
 */
function keptLine({ lead, lowest, run, minutes, objectives }: {
  readonly lead: readonly number[]
  readonly lowest: number
  readonly run: Run
  readonly minutes: number
  readonly objectives: string | null
}): Told | null {
  const level = lead.findIndex((gold, minute) => minute > lowest && gold > 0)
  if (-lead[lowest]! >= HOLE_GOLD / 2 && level > 0) {
    return [35, `came back from ${thousands(-lead[lowest]!)} gold down to draw level at ${level} minutes.`]
  }
  if (run.length >= 7) return [20 + run.length, `took ${run.length} kills in a row from ${duration(run.from)}.`]
  if (objectives !== null) return [10, `took ${objectives}.`]
  return minutes >= 40 ? [10, `held on for ${minutes} minutes.`] : null
}
