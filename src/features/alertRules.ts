/**
 * The decisions behind highlight alerts, server records and milestones.
 *
 * Pure on purpose — no Prisma, Discord or env imports — so every rule here is
 * tested against fixtures. The database halves live in `highlights.ts`,
 * `records.ts` and `milestones.ts`.
 *
 * Everything in this module answers "is this worth celebrating?". Nothing here
 * can produce a negative callout: there is no demotion result, no loss streak
 * and no worst-of comparison to return.
 */

/* ---------------------------------------------------------------- rank-ups */

/** Low to high. Riot's own vocabulary; an unknown tier is simply not ranked. */
export const TIERS = [
  'IRON',
  'BRONZE',
  'SILVER',
  'GOLD',
  'PLATINUM',
  'EMERALD',
  'DIAMOND',
  'MASTER',
  'GRANDMASTER',
  'CHALLENGER',
] as const

/** Low to high. Riot calls this `rank` on a league entry. */
export const DIVISIONS = ['IV', 'III', 'II', 'I'] as const

export interface RankPosition {
  readonly tier: string
  readonly division: string
}

/**
 * A single comparable number for a rank, or null if Riot sent a tier we do not
 * know. Apex tiers only ever use division I, which this handles without a case.
 */
export function rankValue(position: RankPosition): number | null {
  const tier = TIERS.indexOf(position.tier.toUpperCase() as (typeof TIERS)[number])
  if (tier === -1) return null

  const division = DIVISIONS.indexOf(position.division.toUpperCase() as (typeof DIVISIONS)[number])
  return tier * DIVISIONS.length + (division === -1 ? 0 : division)
}

/**
 * Whether a player climbed.
 *
 * One-directional by construction: there is no demotion counterpart to call,
 * because a demotion post is the LP-shaming the bot must never do. The first
 * snapshot is never a promotion either — otherwise every player would be
 * congratulated the first time the bot ever saw their rank.
 */
export function isPromotion(before: RankPosition | null, after: RankPosition): boolean {
  if (before === null) return false

  const from = rankValue(before)
  const to = rankValue(after)
  if (from === null || to === null) return false

  return to > from
}

/** "GOLD II" — display form, used in the alert. */
export const rankLabel = (position: RankPosition): string =>
  `${position.tier.charAt(0)}${position.tier.slice(1).toLowerCase()} ${position.division}`

/* ------------------------------------------------------------- multi-kills */

export type MultiKill = 'PENTAKILL' | 'QUADRAKILL'

/**
 * The biggest multi-kill worth an alert, or null.
 *
 * Penta wins outright: Riot's counters are not mutually exclusive, so a
 * pentakill game can carry a quadra count too.
 */
export function multiKillOf(participant: {
  readonly pentaKills: number
  readonly quadraKills: number
}): MultiKill | null {
  if (participant.pentaKills > 0) return 'PENTAKILL'
  if (participant.quadraKills > 0) return 'QUADRAKILL'
  return null
}

/* ---------------------------------------------------------------- records */

export type RecordKey =
  | 'HIGHEST_SCORE'
  | 'MOST_KILLS'
  | 'MOST_ASSISTS'
  | 'MOST_DAMAGE'
  | 'HIGHEST_VISION'
  | 'BEST_CS_PER_MIN'
  | 'MOST_OBJECTIVES'
  | 'LONGEST_WIN_STREAK'
  | 'MOST_MVPS'
  | 'MOST_GAMES'

/**
 * Every record is a best. There is deliberately no "most deaths" key, no
 * longest losing run and no lowest anything — adding one would break the
 * honour-never-shame rule the whole bot is built on.
 *
 * Two kinds live here together. Most are the best single game anyone has
 * had; `LONGEST_WIN_STREAK`, `MOST_MVPS` and `MOST_GAMES` are career totals
 * that climb as people keep playing. Both belong on a hall of fame.
 */
export const RECORD_LABELS: Record<RecordKey, string> = {
  HIGHEST_SCORE: 'Highest performance score',
  MOST_KILLS: 'Most kills in a game',
  MOST_ASSISTS: 'Most assists in a game',
  MOST_DAMAGE: 'Most champion damage',
  HIGHEST_VISION: 'Highest vision score',
  BEST_CS_PER_MIN: 'Highest CS/min',
  MOST_OBJECTIVES: 'Most objective takedowns',
  LONGEST_WIN_STREAK: 'Longest win streak',
  MOST_MVPS: 'Most MVPs',
  MOST_GAMES: 'Most ranked games',
}

/** Which records are career totals rather than one game's worth. */
export const CAREER_RECORDS: readonly RecordKey[] = [
  'LONGEST_WIN_STREAK',
  'MOST_MVPS',
  'MOST_GAMES',
]

/** A fixed order, so the hall of fame does not shuffle between calls. */
export const RECORD_ORDER: readonly RecordKey[] = [
  // Career totals first — they are the ones that say who has been here.
  'MOST_GAMES',
  'MOST_MVPS',
  'LONGEST_WIN_STREAK',
  // Then the best single games.
  'HIGHEST_SCORE',
  'MOST_KILLS',
  'MOST_ASSISTS',
  'MOST_DAMAGE',
  'HIGHEST_VISION',
  'BEST_CS_PER_MIN',
  'MOST_OBJECTIVES',
]

/** Scores and CS/min carry a decimal; damage is big enough to want a comma. */
export function formatRecordValue(key: RecordKey, value: number): string {
  if (key === 'HIGHEST_SCORE' || key === 'BEST_CS_PER_MIN') return value.toFixed(1)
  if (key === 'MOST_DAMAGE') return Math.round(value).toLocaleString('en-US')
  return String(Math.round(value))
}

/**
 * Strictly greater, so matching the record does not re-announce it and the
 * first holder is set when there is no record yet.
 */
export function beatsRecord(
  current: { readonly value: number } | null,
  candidate: { readonly value: number },
): boolean {
  return current === null || candidate.value > current.value
}

/**
 * Who holds a "most of" record: the highest count, and on a tie whoever got
 * there first, the same as if it had been kept game by game. Takes one entry
 * per thing counted, oldest first.
 */
export function firstToMost(puuids: readonly string[]): { readonly puuid: string; readonly value: number } | null {
  const counts = new Map<string, number>()
  let most: { puuid: string; value: number } | null = null
  for (const puuid of puuids) {
    const value = (counts.get(puuid) ?? 0) + 1
    counts.set(puuid, value)
    if (beatsRecord(most, { value })) most = { puuid, value }
  }
  return most
}

/** Who holds the longest win streak, first to reach it on a tie. Takes everyone's games, oldest first. */
export function firstToStreak(
  games: readonly { readonly puuid: string; readonly win: boolean }[],
): { readonly puuid: string; readonly value: number } | null {
  const runs = new Map<string, number>()
  let longest: { puuid: string; value: number } | null = null
  for (const { puuid, win } of games) {
    const value = win ? (runs.get(puuid) ?? 0) + 1 : 0
    runs.set(puuid, value)
    if (value > 0 && beatsRecord(longest, { value })) longest = { puuid, value }
  }
  return longest
}

/**
 * How far a running total has to climb before it is announced again.
 *
 * These three go up by one at a time, so announcing each step turns the
 * channel into a counter: replaying 2026-12-08 to 2026-12-21, 17 of the 20
 * record cards were the games total going 22, 23, 24...
 */
export const RECORD_STEPS: Partial<Record<RecordKey, number>> = {
  MOST_GAMES: 10,
  MOST_MVPS: 5,
  LONGEST_WIN_STREAK: 5,
}

/**
 * Whether a broken record is worth a post.
 *
 * The row is written every time, so `/records` stays exact; this only decides
 * whether the channel hears about it. A single-game best always posts. A
 * running total posts when it crosses a step, and MVPs and win streaks also
 * post when someone new takes the record. Games does not: two players who
 * queue together would trade that one back and forth all night.
 */
export function announcesRecord(record: {
  readonly key: RecordKey
  readonly value: number
  readonly previous: number | null
  /** True when the record was held by somebody else until now. */
  readonly newHolder: boolean
}): boolean {
  const every = RECORD_STEPS[record.key]
  if (every === undefined) return true
  if (record.newHolder && record.key !== 'MOST_GAMES') return true

  const step = (value: number): number => Math.floor(value / every)
  return step(record.value) > step(record.previous ?? 0)
}

/** Longest run of wins. Takes results oldest-first. */
export function longestWinStreak(results: readonly boolean[]): number {
  let best = 0
  let run = 0
  for (const win of results) {
    run = win ? run + 1 : 0
    if (run > best) best = run
  }
  return best
}

/**
 * The streak a player is on right now. Takes results oldest-first.
 *
 * Only ever counts wins — a losing run has no counterpart function, because
 * the bot never posts one.
 */
export function currentWinStreak(results: readonly boolean[]): number {
  let run = 0
  for (const win of results) run = win ? run + 1 : 0
  return run
}

/**
 * The day a running total was reached: when the game that got it there was
 * played, not when the bot wrote it down. Those differ for a recovered game.
 * Takes games oldest-first, and is null when they no longer add up to `value`.
 */
export function careerRecordDate(
  key: RecordKey,
  value: number,
  games: readonly { readonly startedAt: Date; readonly win: boolean; readonly isMvp: boolean }[],
): Date | null {
  if (key === 'LONGEST_WIN_STREAK') {
    let run = 0
    for (const game of games) {
      run = game.win ? run + 1 : 0
      if (run >= value) return game.startedAt
    }
    return null
  }
  const counted = key === 'MOST_MVPS' ? games.filter((game) => game.isMvp) : games
  return counted[value - 1]?.startedAt ?? null
}

/* ------------------------------------------------------- milestones */

/**
 * Milestones are threshold crossings, not one-offs per subject.
 *
 * The first design gave a milestone for the first win on each champion. It
 * read well for a week and then stopped working: there are 170-odd champions,
 * every one of them eventually produces a row, and `/profile` grew without
 * limit. A milestone has to be rare to mean anything.
 *
 * So every milestone now belongs to a *family* with a ladder of thresholds.
 * Crossing a rung fires once, in the channel, which is where the celebration
 * belongs. `/profile` then shows only the highest rung reached per family —
 * three lines, forever, however many games get played.
 */
export type MilestoneKey = 'GAMES_PLAYED' | 'MVP_COUNT' | 'CHAMPION_POOL'

/**
 * The rungs. Each is a count the player has to reach.
 *
 * CHAMPION_POOL counts champions *won* on at least once — it is what the old
 * per-champion milestone was really reaching for (reward variety), expressed
 * so that it cannot grow past the last rung.
 */
export const MILESTONE_LADDERS = {
  GAMES_PLAYED: [10, 25, 50, 100, 250, 500, 1000],
  MVP_COUNT: [1, 5, 10, 25, 50, 100],
  CHAMPION_POOL: [3, 5, 10, 20, 35, 50, 75],
} as const satisfies Record<MilestoneKey, readonly number[]>

export const MILESTONE_LABELS: Record<MilestoneKey, string> = {
  GAMES_PLAYED: 'Ranked games',
  MVP_COUNT: 'MVPs',
  CHAMPION_POOL: 'Champion pool',
}

export interface MilestoneHit {
  readonly key: MilestoneKey
  /** The rung reached, as a string — the `detail` column is the unique key. */
  readonly detail: string
}

export interface MilestoneCounts {
  readonly games: number
  readonly mvps: number
  /** Distinct champions this player has won on at least once. */
  readonly championsWonOn: number
}

/** The highest rung of a ladder that `count` has reached, or null. */
function rungReached(ladder: readonly number[], count: number): number | null {
  let reached: number | null = null
  for (const rung of ladder) if (count >= rung) reached = rung
  return reached
}

/**
 * Which milestones this game reached. The caller still has to persist them
 * before announcing — that, plus the unique constraint, is what makes each
 * one fire exactly once.
 *
 * Only the highest rung per family is returned. A backfill that jumps a
 * player from 0 to 300 games should announce "250 ranked games", not every
 * rung below it in one burst.
 */
export function milestonesReached(counts: MilestoneCounts): MilestoneHit[] {
  const hits: MilestoneHit[] = []
  const add = (key: MilestoneKey, count: number): void => {
    const rung = rungReached(MILESTONE_LADDERS[key], count)
    if (rung !== null) hits.push({ key, detail: String(rung) })
  }

  add('GAMES_PLAYED', counts.games)
  add('MVP_COUNT', counts.mvps)
  add('CHAMPION_POOL', counts.championsWonOn)

  return hits
}

/** The rung after this one, as a label ("Won on 10 champions"), or null at the top. */
export function nextMilestoneLabel(hit: MilestoneHit): string | null {
  const next = MILESTONE_LADDERS[hit.key].find((rung) => rung > Number(hit.detail))
  return next === undefined ? null : milestoneLabel({ key: hit.key, detail: String(next) })
}

export interface NextRung {
  /** The milestone waiting there, e.g. "100 ranked games". */
  readonly label: string
  readonly have: number
  readonly need: number
}

/** The next rung of every ladder a player has not finished, nearest first. */
export function nextRungs(counts: MilestoneCounts): NextRung[] {
  const next = (key: MilestoneKey, have: number): NextRung[] => {
    const need = MILESTONE_LADDERS[key].find((rung) => rung > have)
    return need === undefined ? [] : [{ label: milestoneLabel({ key, detail: String(need) }), have, need }]
  }

  return [
    ...next('GAMES_PLAYED', counts.games),
    ...next('MVP_COUNT', counts.mvps),
    ...next('CHAMPION_POOL', counts.championsWonOn),
  ].sort((a, b) => b.have / b.need - a.have / a.need)
}

/** A milestone's display name, with its rung folded in. */
export function milestoneLabel(hit: MilestoneHit): string {
  const rung = Number(hit.detail)
  const plural = rung === 1 ? '' : 's'

  switch (hit.key) {
    case 'GAMES_PLAYED':
      return `${rung} ranked game${plural}`
    case 'MVP_COUNT':
      return rung === 1 ? 'First MVP' : `${rung} MVPs`
    case 'CHAMPION_POOL':
      return `Won on ${rung} champions`
  }
}

/**
 * What `/profile` lists: the top rung of each family, nothing below it.
 *
 * This is the cap. Rows for rungs already passed stay in the database as
 * history — they are what the channel announced at the time — but the card
 * only ever shows one line per family.
 */
export function topMilestones<T extends MilestoneHit>(
  rows: readonly T[],
  currentMvpCount = Infinity,
): T[] {
  const best = new Map<MilestoneKey, T>()

  for (const row of rows) {
    // A key outside the current ladders is a retired milestone. Keep the row,
    // leave it off the card.
    if (!(row.key in MILESTONE_LADDERS)) continue
    // Rescoring can change the current total. Keep previously announced rows in history.
    if (row.key === 'MVP_COUNT' && Number(row.detail) > currentMvpCount) continue

    const held = best.get(row.key)
    if (!held || Number(row.detail) > Number(held.detail)) best.set(row.key, row)
  }

  const order: readonly MilestoneKey[] = ['GAMES_PLAYED', 'MVP_COUNT', 'CHAMPION_POOL']
  return order.flatMap((key) => {
    const row = best.get(key)
    return row ? [row] : []
  })
}

/* -------------------------------------------------------- signature champ */

/** A champion needs this many games before it can be someone's signature. */
export const SIGNATURE_MIN_GAMES = 5

export interface ChampionRun {
  readonly champion: string
  readonly games: number
  readonly avgScore: number
}

/** Best average score on a champion with enough games, or null. */
export function signatureChamp(runs: readonly ChampionRun[]): ChampionRun | null {
  return (
    [...runs]
      .filter((run) => run.games >= SIGNATURE_MIN_GAMES)
      .sort((a, b) => b.avgScore - a.avgScore || b.games - a.games)[0] ?? null
  )
}
