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

export type RecordKey = 'HIGHEST_SCORE' | 'MOST_KILLS' | 'LONGEST_WIN_STREAK' | 'MOST_MVPS'

/** Every record is a best. There is deliberately no "most deaths" key. */
export const RECORD_LABELS: Record<RecordKey, string> = {
  HIGHEST_SCORE: 'Highest performance score',
  MOST_KILLS: 'Most kills in a game',
  LONGEST_WIN_STREAK: 'Longest win streak',
  MOST_MVPS: 'Most MVPs',
}

/** Scores carry a decimal; kills, streaks and MVP counts are whole numbers. */
export function formatRecordValue(key: RecordKey, value: number): string {
  return key === 'HIGHEST_SCORE' ? value.toFixed(1) : String(Math.round(value))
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

/* ------------------------------------------------------- milestones */

export type MilestoneKey = 'TENTH_MVP' | 'HUNDREDTH_GAME' | 'FIRST_WIN_ON_CHAMPION'

export const MVP_MILESTONE = 10
export const GAME_MILESTONE = 100

export const MILESTONE_LABELS: Record<MilestoneKey, string> = {
  TENTH_MVP: '10th MVP',
  HUNDREDTH_GAME: '100th tracked game',
  FIRST_WIN_ON_CHAMPION: 'First win on a new champion',
}

export interface MilestoneHit {
  readonly key: MilestoneKey
  /** Qualifier for a milestone that can repeat per subject, e.g. a champion. */
  readonly detail: string
}

export interface MilestoneCounts {
  readonly mvps: number
  readonly games: number
  /** The champion played in the game just processed, and whether it was won. */
  readonly champion: string
  readonly won: boolean
  /** Whether this player had already won on that champion before this game. */
  readonly hadWonChampionBefore: boolean
}

/**
 * Which milestones this game reached. The caller still has to persist them
 * before announcing — that, plus the unique constraint, is what makes each
 * one fire exactly once.
 */
export function milestonesReached(counts: MilestoneCounts): MilestoneHit[] {
  const hits: MilestoneHit[] = []

  if (counts.mvps >= MVP_MILESTONE) hits.push({ key: 'TENTH_MVP', detail: '' })
  if (counts.games >= GAME_MILESTONE) hits.push({ key: 'HUNDREDTH_GAME', detail: '' })
  if (counts.won && !counts.hadWonChampionBefore) {
    hits.push({ key: 'FIRST_WIN_ON_CHAMPION', detail: counts.champion })
  }

  return hits
}

/** A milestone's display name, with its subject folded in where it has one. */
export function milestoneLabel(hit: MilestoneHit): string {
  return hit.key === 'FIRST_WIN_ON_CHAMPION'
    ? `First win on ${hit.detail}`
    : MILESTONE_LABELS[hit.key]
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
