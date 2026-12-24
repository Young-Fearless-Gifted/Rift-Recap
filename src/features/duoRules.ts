/**
 * Pair and lineup math over squad games.
 *
 * Pure on purpose: no Prisma, Discord or env imports, so the aggregation can be
 * tested against fixtures instead of a live database.
 *
 * Pair and lineup totals describe games played together. The weekly squad board
 * picks one positive result per category.
 */

/** One linked player's row in one squad game. */
export interface SquadAppearance {
  readonly matchId: string
  readonly puuid: string
  readonly win: boolean
  /** That player's performance score for that game, 0-10. */
  readonly score: number
  readonly isFullSquad: boolean
  /** What they played that game, for the pair's portraits. */
  readonly champion: string
  readonly role?: string | null

  /* The rest describes the game itself, for the Full Squad totals. Optional
     so the duo fixtures, which care only about who won, stay readable. */
  readonly kills?: number
  readonly deaths?: number
  readonly assists?: number
  readonly objectiveTakedowns?: number
  readonly visionScore?: number
  readonly csPerMinute?: number
  /** Their share of the team's damage to champions, 0–1. */
  readonly damageShare?: number
  readonly queueId?: number
  readonly teamId?: number
  readonly isMvp?: boolean
  /** When the game started — the order a win streak is counted in. */
  readonly startedAt?: Date
  /** Game length, for hours spent together. */
  readonly durationS?: number
}

export interface DuoRecord {
  /** Always sorted, so a pair has one stable identity. */
  readonly puuids: readonly [string, string]
  readonly games: number
  readonly wins: number
  readonly losses: number
  /** Mean of both players' scores across their shared games. */
  readonly avgScore: number
  /** Their best shared game, by the two scores averaged. */
  readonly bestMatchId: string | null
  readonly bestAvgScore: number
  /**
   * What each of them plays most *in the games they played together*, lined
   * up with `puuids`. Most-played rather than most-recent: one off-role game
   * should not change the face of a seventeen-game partnership.
   */
  readonly champions: readonly [string | null, string | null]
  /** The two champions they bring together most, lined up with `puuids`. */
  readonly combo: DuoCombo
}

export interface DuoCombo {
  readonly champions: readonly [string, string]
  readonly games: number
  readonly wins: number
}

export interface LineupRecord {
  /** Sorted puuids of a Full Squad lineup. */
  readonly puuids: readonly string[]
  readonly games: number
  readonly wins: number
  readonly losses: number
  readonly avgScore: number
  /** Hours spent in games with this exact five. */
  readonly hours: number
  /** Longest run of wins with this exact five. */
  readonly bestRun: number
  /** Most recent match played by this exact five. */
  readonly lastPlayedAt?: Date
}

/** What the stack has done together, added up. Never per player. */
export interface StackTotals {
  readonly kills: number
  readonly deaths: number
  readonly assists: number
  readonly objectives: number
  readonly vision: number
  /** Hours of game time with the whole stack on one team. */
  readonly hours: number
}

/** How often each member took MVP in Full Squad games. */
export interface StackMvp {
  readonly puuid: string
  readonly mvps: number
}

export interface StackSummary {
  readonly games: number
  readonly wins: number
  readonly losses: number
  /** Mean score across every player in every Full Squad game. */
  readonly avgScore: number
  /**
   * The lineup that plays together most, with the games they have.
   *
   * `crowned` says whether it earned the Best Five crown. A lineup that plays
   * most is not thereby the best one, and calling a losing record "best"
   * reads as a dig at the five people named — see `listedDuos`.
   */
  readonly lineup: LineupRecord | null
  /** Every five-player lineup recorded for this server, featured lineup first. */
  readonly lineups: readonly LineupRecord[]
  readonly crowned: boolean
  readonly totals: StackTotals
  /** Longest run of wins with the stack together. */
  readonly bestRun: number
  /** Members with at least one Full Squad MVP, most first. */
  readonly mvps: readonly StackMvp[]
}

/** A pair needs this many games together before it can be crowned best duo. */
export const MIN_DUO_GAMES = 3

/** A lineup needs this many games before it can be crowned Best Five. */
export const MIN_LINEUP_GAMES = 3

export const winRate = (record: { games: number; wins: number }): number =>
  record.games === 0 ? 0 : record.wins / record.games

/** Group appearances into the games they belong to, keyed by match id. */
function byMatch(
  appearances: readonly SquadAppearance[],
): Map<string, readonly SquadAppearance[]> {
  const games = new Map<string, SquadAppearance[]>()
  for (const appearance of appearances) {
    const existing = games.get(appearance.matchId)
    if (existing) existing.push(appearance)
    else games.set(appearance.matchId, [appearance])
  }
  return games
}

interface PairTally {
  puuids: [string, string]
  games: number
  wins: number
  scoreTotal: number
  bestMatchId: string | null
  bestAvgScore: number
  /** Champion counts per player, in the same order as `puuids`. */
  champions: [Map<string, number>, Map<string, number>]
  combos: Map<string, { champions: [string, string]; games: number; wins: number }>
}

/** The champion played most. Ties go to the name that sorts first, for stability. */
export function favourite(counts: ReadonlyMap<string, number>): string | null {
  let best: string | null = null
  let bestGames = 0

  for (const [champion, games] of counts) {
    if (games > bestGames || (games === bestGames && best !== null && champion < best)) {
      best = champion
      bestGames = games
    }
  }
  return best
}

/**
 * Every pair of linked players who were on the same team in the same game.
 *
 * A 3-stack counts for all three pairs inside it, which is what "played
 * together" means — it needs no extra table.
 */
export function duoRecordsFrom(appearances: readonly SquadAppearance[]): DuoRecord[] {
  const tallies = new Map<string, PairTally>()

  for (const [matchId, roster] of byMatch(appearances)) {
    const sorted = [...roster].sort((a, b) => a.puuid.localeCompare(b.puuid))

    for (let i = 0; i < sorted.length; i += 1) {
      for (let j = i + 1; j < sorted.length; j += 1) {
        const a = sorted[i]
        const b = sorted[j]
        if (!a || !b) continue

        const key = `${a.puuid}|${b.puuid}`
        const pairAvg = (a.score + b.score) / 2
        const tally =
          tallies.get(key) ??
          ({
            puuids: [a.puuid, b.puuid],
            games: 0,
            wins: 0,
            scoreTotal: 0,
            bestMatchId: null,
            bestAvgScore: 0,
            champions: [new Map<string, number>(), new Map<string, number>()],
            combos: new Map(),
          } satisfies PairTally)

        tally.games += 1
        tally.champions[0].set(a.champion, (tally.champions[0].get(a.champion) ?? 0) + 1)
        tally.champions[1].set(b.champion, (tally.champions[1].get(b.champion) ?? 0) + 1)
        // Same team in the same game, so one win flag covers the pair.
        if (a.win) tally.wins += 1
        const picks = `${a.champion}|${b.champion}`
        const combo = tally.combos.get(picks) ?? { champions: [a.champion, b.champion], games: 0, wins: 0 }
        combo.games += 1
        if (a.win) combo.wins += 1
        tally.combos.set(picks, combo)
        tally.scoreTotal += pairAvg
        if (tally.bestMatchId === null || pairAvg > tally.bestAvgScore) {
          tally.bestMatchId = matchId
          tally.bestAvgScore = pairAvg
        }

        tallies.set(key, tally)
      }
    }
  }

  return [...tallies.values()].map((tally) => ({
    puuids: tally.puuids,
    games: tally.games,
    wins: tally.wins,
    losses: tally.games - tally.wins,
    avgScore: tally.scoreTotal / tally.games,
    bestMatchId: tally.bestMatchId,
    bestAvgScore: tally.bestAvgScore,
    champions: [favourite(tally.champions[0]), favourite(tally.champions[1])],
    combo: [...tally.combos.values()].sort(
      (a, b) => b.games - a.games || b.wins - a.wins || a.champions.join().localeCompare(b.champions.join()),
    )[0]!,
  }))
}

/** Best record together first. Ties break toward the pair with more games. */
export function rankDuos(records: readonly DuoRecord[]): DuoRecord[] {
  return [...records].sort(
    (a, b) =>
      winRate(b) - winRate(a) ||
      b.games - a.games ||
      b.avgScore - a.avgScore ||
      a.puuids[0].localeCompare(b.puuids[0]),
  )
}

/** The best public duo with enough games to earn the crown. */
export function crownedDuo(records: readonly DuoRecord[]): DuoRecord | null {
  return listedDuos(records.filter((record) => record.games >= MIN_DUO_GAMES))[0] ?? null
}

/**
 * The pairs worth printing: those at or above an even record.
 *
 * Pairs below that still count toward their own `/duo` lookup, but they are
 * never printed in a server-wide list, because the bottom of a sorted list
 * reads as a callout and this bot does not do those.
 */
export function listedDuos(records: readonly DuoRecord[]): DuoRecord[] {
  return rankDuos(records.filter((record) => record.wins >= record.losses))
}

/** A specific pair's record together, in either argument order. */
export function duoBetween(
  records: readonly DuoRecord[],
  puuidA: string,
  puuidB: string,
): DuoRecord | null {
  const [first, second] = [puuidA, puuidB].sort((a, b) => a.localeCompare(b))
  return (
    records.find((record) => record.puuids[0] === first && record.puuids[1] === second) ?? null
  )
}

/** Full Squad lineups, grouped by exactly who was in them. */
export function lineupRecordsFrom(appearances: readonly SquadAppearance[]): LineupRecord[] {
  const tallies = new Map<
    string,
    {
      puuids: string[]
      games: number
      wins: number
      scoreTotal: number
      players: number
      seconds: number
      lastPlayedAt?: Date
      matches: Array<{ matchId: string; win: boolean; at: number }>
    }
  >()

  for (const [matchId, roster] of byMatch(appearances.filter((a) => a.isFullSquad))) {
    const sorted = [...roster].sort((a, b) => a.puuid.localeCompare(b.puuid))
    const puuids = sorted.map((appearance) => appearance.puuid)
    const key = puuids.join('|')

    const tally = tallies.get(key) ?? {
      puuids,
      games: 0,
      wins: 0,
      scoreTotal: 0,
      players: 0,
      seconds: 0,
      lastPlayedAt: undefined,
      matches: [],
    }
    const win = sorted[0]?.win ?? false
    const startedAt = sorted[0]?.startedAt
    tally.games += 1
    if (win) tally.wins += 1
    tally.scoreTotal += sorted.reduce((sum, appearance) => sum + appearance.score, 0)
    tally.players += sorted.length
    tally.seconds += sorted[0]?.durationS ?? 0
    if (startedAt && (!tally.lastPlayedAt || startedAt.getTime() > tally.lastPlayedAt.getTime())) {
      tally.lastPlayedAt = startedAt
    }
    tally.matches.push({ matchId, win, at: startedAt?.getTime() ?? 0 })
    tallies.set(key, tally)
  }

  return [...tallies.values()].map((tally) => {
    const ordered = [...tally.matches].sort((a, b) => a.at - b.at || a.matchId.localeCompare(b.matchId))
    let run = 0
    let streak = 0
    for (const match of ordered) {
      run = match.win ? run + 1 : 0
      streak = Math.max(streak, run)
    }

    return {
      puuids: tally.puuids,
      games: tally.games,
      wins: tally.wins,
      losses: tally.games - tally.wins,
      avgScore: tally.players === 0 ? 0 : tally.scoreTotal / tally.players,
      hours: tally.seconds / 3_600,
      bestRun: streak,
      lastPlayedAt: tally.lastPlayedAt,
    }
  })
}

type LineupCore = Pick<LineupRecord, 'puuids' | 'games' | 'wins' | 'losses' | 'avgScore'>

/**
 * The lineup of five with the best record, once one has enough games.
 *
 * At or above an even record only, exactly like `listedDuos`. Crowning a
 * losing lineup "Best Five" names five people and calls their worst number
 * their best, which is the callout this bot does not do. With one lineup and
 * a losing record there is simply no Best Five yet, and `stackSummaryFrom`
 * shows the lineup without the crown instead.
 */
export function bestFive<T extends LineupCore>(records: readonly T[]): T | null {
  return (
    [...records]
      .filter((record) => record.games >= MIN_LINEUP_GAMES && record.wins >= record.losses)
      .sort(
        (a, b) =>
          winRate(b) - winRate(a) ||
          b.games - a.games ||
          b.avgScore - a.avgScore ||
          a.puuids.join('|').localeCompare(b.puuids.join('|')),
      )[0] ?? null
  )
}

const LINEUP_ORDER = new Map(['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY']
  .map((role, index) => [role, index]))

/** Top to Support, then by puuid so a missing role cannot shuffle the row. */
export const inLineupOrder = <T extends { readonly puuid: string; readonly role?: string | null }>(
  players: readonly T[],
): T[] =>
  [...players].sort((a, b) =>
    (LINEUP_ORDER.get(a.role ?? '') ?? LINEUP_ORDER.size) -
    (LINEUP_ORDER.get(b.role ?? '') ?? LINEUP_ORDER.size) ||
    a.puuid.localeCompare(b.puuid),
  )

export interface FeaturedLineupGame {
  readonly matchId: string
  readonly teamId?: number
  readonly players: readonly SquadAppearance[]
  readonly win: boolean
  readonly avgScore: number
  readonly startedAt?: Date
  readonly durationS?: number
  readonly queueId?: number
}

/** Prefer the best-scoring win by this exact five. With no wins, use the latest game. */
export function featuredLineupGame(
  appearances: readonly SquadAppearance[],
  puuids: readonly string[],
): FeaturedLineupGame | null {
  const members = new Set(puuids)
  if (members.size !== 5) return null
  const matches = [...byMatch(appearances.filter((row) => row.isFullSquad)).entries()]
    .filter(([, rows]) => rows.length === members.size &&
      new Set(rows.map((row) => row.puuid)).size === members.size &&
      rows.every((row) => members.has(row.puuid)),
    )
    .map(([matchId, players]) => ({
      matchId,
      teamId: players[0]?.teamId,
      players,
      win: players[0]?.win ?? false,
      avgScore: players.reduce((sum, row) => sum + row.score, 0) / players.length,
      startedAt: players[0]?.startedAt,
      durationS: players[0]?.durationS,
      queueId: players[0]?.queueId,
    }))
    .sort((a, b) =>
      Number(b.win) - Number(a.win) ||
      (a.win && b.win ? b.avgScore - a.avgScore : 0) ||
      (b.startedAt?.getTime() ?? 0) - (a.startedAt?.getTime() ?? 0) ||
      b.matchId.localeCompare(a.matchId),
    )

  const match = matches[0]
  if (!match) return null
  return { ...match, players: inLineupOrder(match.players) }
}

export interface SquadGameEntry {
  readonly matchId: string
  readonly win: boolean
  readonly isFullSquad: boolean
  readonly queueId?: number
  readonly startedAt?: Date
  /** The linked players in it, Top to Support. */
  readonly players: readonly SquadAppearance[]
}

/** The latest games played together, newest first. */
export function latestSquadGames(
  appearances: readonly SquadAppearance[],
  limit: number,
): SquadGameEntry[] {
  return [...byMatch(appearances)]
    .flatMap(([matchId, players]) => {
      const first = players[0]
      if (!first) return []
      const { win, isFullSquad, queueId, startedAt } = first
      return [{ matchId, win, isFullSquad, queueId, startedAt, players: inLineupOrder(players) }]
    })
    .sort((a, b) =>
      (b.startedAt?.getTime() ?? 0) - (a.startedAt?.getTime() ?? 0) || b.matchId.localeCompare(a.matchId),
    )
    .slice(0, limit)
}

/** The lineup that has played together most — crowned or not. */
export function mostPlayedLineup<T extends LineupCore>(records: readonly T[]): T | null {
  return (
    [...records].sort(
      (a, b) =>
        b.games - a.games ||
        b.avgScore - a.avgScore ||
        a.puuids.join('|').localeCompare(b.puuids.join('|')),
    )[0] ?? null
  )
}

/**
 * Every five-player lineup in browse order: the crowned Best Five first when
 * one exists, followed by the rest ordered by games played together (never by
 * worst record).
 */
export function orderedLineups<T extends LineupCore>(records: readonly T[]): T[] {
  const byGames = [...records].sort(
    (a, b) =>
      b.games - a.games ||
      b.avgScore - a.avgScore ||
      a.puuids.join('|').localeCompare(b.puuids.join('|')),
  )
  const crowned = bestFive(records)
  if (!crowned) return byGames
  const crownedKey = crowned.puuids.join('|')
  return [crowned, ...byGames.filter((record) => record.puuids.join('|') !== crownedKey)]
}

export const STACK_MILESTONE_LADDERS = {
  games: [5, 10, 25, 50, 100],
  wins: [1, 3, 5, 10, 25, 50],
  streak: [3, 5, 10],
} as const

export interface StackMilestones {
  readonly earned: readonly string[]
  readonly next: string | null
}

/** Shared milestones earned by one exact five-player lineup, plus its next rung. */
export function stackMilestonesFor(lineup: {
  readonly games: number
  readonly wins: number
  readonly bestRun: number
}): StackMilestones {
  const highest = (ladder: readonly number[], count: number): number | null => {
    let reached: number | null = null
    for (const rung of ladder) if (count >= rung) reached = rung
    return reached
  }

  const earned: string[] = []
  const gamesRung = highest(STACK_MILESTONE_LADDERS.games, lineup.games)
  if (gamesRung !== null) earned.push(`${gamesRung} games together`)

  const winsRung = highest(STACK_MILESTONE_LADDERS.wins, lineup.wins)
  if (winsRung !== null) {
    earned.push(winsRung === 1 ? 'First win together' : `${winsRung} wins together`)
  }

  const streakRung = highest(STACK_MILESTONE_LADDERS.streak, lineup.bestRun)
  if (streakRung !== null) earned.push(`${streakRung} wins in a row`)

  const nextGames = STACK_MILESTONE_LADDERS.games.find((rung) => lineup.games < rung)
  const nextWins = STACK_MILESTONE_LADDERS.wins.find((rung) => lineup.wins < rung)
  const next =
    nextGames !== undefined
      ? `${lineup.games} of ${nextGames} games together`
      : nextWins !== undefined
        ? `${lineup.wins} of ${nextWins} wins together`
        : null

  return { earned, next }
}

/** Everything the stack has racked up together. */
export function stackTotals(appearances: readonly SquadAppearance[]): StackTotals {
  const add = (pick: (a: SquadAppearance) => number | undefined): number =>
    appearances.reduce((sum, appearance) => sum + (pick(appearance) ?? 0), 0)

  // Game length is a property of the match, not of each player in it, so it
  // is counted once per match rather than once per appearance.
  const seen = new Map<string, number>()
  for (const appearance of appearances) {
    if (!seen.has(appearance.matchId)) seen.set(appearance.matchId, appearance.durationS ?? 0)
  }
  const seconds = [...seen.values()].reduce((sum, value) => sum + value, 0)

  return {
    kills: add((a) => a.kills),
    deaths: add((a) => a.deaths),
    assists: add((a) => a.assists),
    objectives: add((a) => a.objectiveTakedowns),
    vision: add((a) => a.visionScore),
    hours: seconds / 3_600,
  }
}

/** The longest run of wins, oldest game first. */
export function bestRun(appearances: readonly SquadAppearance[]): number {
  const games = [...byMatch(appearances).entries()]
    .map(([matchId, rows]) => ({
      matchId,
      win: rows[0]?.win ?? false,
      at: rows[0]?.startedAt?.getTime() ?? 0,
    }))
    .sort((a, b) => a.at - b.at || a.matchId.localeCompare(b.matchId))

  let run = 0
  let best = 0
  for (const game of games) {
    run = game.win ? run + 1 : 0
    best = Math.max(best, run)
  }
  return best
}

/**
 * Full Squad MVPs per player, most first.
 *
 * Everyone listed has at least one, so this is a spread of credit and not a
 * ranking with a bottom: a member with none is simply absent.
 */
export function stackMvps(appearances: readonly SquadAppearance[]): StackMvp[] {
  const counts = new Map<string, number>()
  for (const appearance of appearances) {
    if (appearance.isMvp) counts.set(appearance.puuid, (counts.get(appearance.puuid) ?? 0) + 1)
  }

  return [...counts.entries()]
    .map(([puuid, mvps]) => ({ puuid, mvps }))
    .sort((a, b) => b.mvps - a.mvps || a.puuid.localeCompare(b.puuid))
}

/** The whole Full Squad picture for `/stack`. */
export function stackSummaryFrom(appearances: readonly SquadAppearance[]): StackSummary {
  const fullSquad = appearances.filter((appearance) => appearance.isFullSquad)
  const lineups = orderedLineups(lineupRecordsFrom(fullSquad))

  const games = lineups.reduce((sum, lineup) => sum + lineup.games, 0)
  const wins = lineups.reduce((sum, lineup) => sum + lineup.wins, 0)
  const scoreTotal = fullSquad.reduce((sum, appearance) => sum + appearance.score, 0)

  const crowned = bestFive(lineups)

  return {
    games,
    wins,
    losses: games - wins,
    avgScore: fullSquad.length === 0 ? 0 : scoreTotal / fullSquad.length,
    lineup: lineups[0] ?? null,
    lineups,
    crowned: crowned !== null,
    totals: stackTotals(fullSquad),
    bestRun: bestRun(fullSquad),
    mvps: stackMvps(fullSquad),
  }
}

const SINGLE_GAME_STATS = ['damageShare', 'visionScore', 'csPerMinute', 'assists'] as const
export type SquadLeaderStat = 'mvps' | (typeof SINGLE_GAME_STATS)[number]

export interface WeeklySquadLeader {
  readonly stat: SquadLeaderStat
  readonly puuid: string
  readonly value: number
  readonly match?: Pick<SquadAppearance, 'champion' | 'queueId' | 'startedAt'>
  /** For a count like MVPs, the champion behind most of it — the row's portrait. */
  readonly champion?: string
}

/** One positive leader per category, from matches with at least two linked teammates. */
export function weeklySquadLeadersFrom(appearances: readonly SquadAppearance[]): WeeklySquadLeader[] {
  const games = [...byMatch(appearances).values()]
    .map((team) => [...new Map(team.map((row) => [row.puuid, row])).values()])
    .filter((team) => team.length >= 2)
  const players = games.flat().sort((a, b) =>
    (b.startedAt?.getTime() ?? 0) - (a.startedAt?.getTime() ?? 0) ||
    a.matchId.localeCompare(b.matchId) || a.puuid.localeCompare(b.puuid),
  )

  const leaders: WeeklySquadLeader[] = []
  const mostMvps = stackMvps(players)[0]
  if (mostMvps) {
    const mvpChampions = new Map<string, number>()
    for (const row of players) {
      if (row.puuid !== mostMvps.puuid || !row.isMvp || !row.champion) continue
      mvpChampions.set(row.champion, (mvpChampions.get(row.champion) ?? 0) + 1)
    }
    const champion = favourite(mvpChampions)
    leaders.push({
      stat: 'mvps',
      puuid: mostMvps.puuid,
      value: mostMvps.mvps,
      ...(champion ? { champion } : {}),
    })
  }

  for (const stat of SINGLE_GAME_STATS) {
    let best: WeeklySquadLeader | undefined
    for (const { puuid, champion, queueId, startedAt, [stat]: value } of players) {
      if (value === undefined || value <= (best?.value ?? 0)) continue
      best = { stat, puuid, value, match: { champion, queueId, startedAt } }
    }
    if (best) leaders.push(best)
  }
  return leaders
}

/** What a lineup is called. Only one that earned it is called the best. */
export function lineupHeading(
  crowned: boolean,
  page = 0,
  totalLineups = 1,
  isMostPlayed = false,
): string {
  if (crowned) return 'Best Five'
  if (page === 0 || isMostPlayed) return 'Most-Played Lineup'
  return totalLineups > 1 ? `Lineup ${page + 1} of ${totalLineups}` : 'Five-Stack Lineup'
}
