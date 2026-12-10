import type { ChampionBaseline, MatchSummary, MatchTimeline, PhaseScores } from '../riot/schemas.ts'
import { SCORED_STATS, championKey, relativePerformance, roleOpponents, type StatLine } from './scoreLeague.ts'

const MINUTE = 60_000
const CHECKPOINT_MS = 5 * MINUTE
const MAX_FRAME_AGE = 90_000
const MIN_CHAMPION_GAMES = 24
const MIN_CHAMPION_PLAYERS = 3
const PHASES = ['early', 'mid', 'late'] as const

/** Compare gold and XP gained within phases using actual frame timestamps. */
export function timelinePhaseScores(
  match: MatchSummary,
  timeline: MatchTimeline,
): ScoringContextPhases {
  if (timeline.metadata.matchId !== match.metadata.matchId) return {}
  const frames = [...timeline.info.frames].sort((a, b) => a.timestamp - b.timestamp)
  const durationMs = match.info.gameDuration * 1_000
  const ids = new Map(timeline.info.participants.map((p) => [p.puuid, String(p.participantId)]))
  const checkpoints = new Map<number, MatchTimeline['info']['frames'][number]>()
  let nextFrame = 0

  for (let time = 0; time <= durationMs; time += CHECKPOINT_MS) {
    while (frames[nextFrame] && frames[nextFrame]!.timestamp <= time) nextFrame++
    const frame = frames[nextFrame - 1]
    if (frame && time - frame.timestamp <= MAX_FRAME_AGE) checkpoints.set(time, frame)
  }

  const scores: ScoringContextPhases = {}
  for (const [puuid, opponent] of roleOpponents(match)) {
    const id = ids.get(puuid)
    const opponentId = ids.get(opponent)
    if (!id || !opponentId || id === opponentId) continue
    const intervals = { early: [] as number[], mid: [] as number[], late: [] as number[] }

    for (let time = CHECKPOINT_MS; time <= durationMs; time += CHECKPOINT_MS) {
      const before = checkpoints.get(time - CHECKPOINT_MS)?.participantFrames
      const after = checkpoints.get(time)?.participantFrames
      const start = before?.[id]
      const end = after?.[id]
      const opponentStart = before?.[opponentId]
      const opponentEnd = after?.[opponentId]
      if (!start || !end || !opponentStart || !opponentEnd) continue

      const gold = end.totalGold - start.totalGold
      const otherGold = opponentEnd.totalGold - opponentStart.totalGold
      const xp = end.xp - start.xp
      const otherXp = opponentEnd.xp - opponentStart.xp
      if (Math.min(gold, otherGold, xp, otherXp) < 0) continue
      if (gold + otherGold + xp + otherXp === 0) continue

      const phase = time <= 15 * MINUTE ? 'early' : time <= 30 * MINUTE ? 'mid' : 'late'
      intervals[phase].push(
        (relativePerformance(gold, otherGold, 1_000) + relativePerformance(xp, otherXp, 1_000)) / 2,
      )
    }

    const phases: PhaseScores = {}
    for (const phase of PHASES) {
      const values = intervals[phase]
      if (values.length > 0) phases[phase] = values.reduce((sum, value) => sum + value, 0) / values.length
    }
    if (Object.keys(phases).length > 0) scores[puuid] = phases
  }
  return scores
}

type ScoringContextPhases = Record<string, PhaseScores>

export interface ChampionSample extends StatLine {
  readonly puuid: string
  readonly champion: string
  readonly role: string | null
}

/** Require several distinct players before using a champion-specific reference. */
export function championBaselines(samples: readonly ChampionSample[]): Record<string, ChampionBaseline> {
  const grouped = new Map<string, ChampionSample[]>()
  for (const sample of samples) {
    if (!sample.role) continue
    const key = championKey(sample.champion, sample.role)
    const bucket = grouped.get(key)
    if (bucket) bucket.push(sample)
    else grouped.set(key, [sample])
  }

  const baselines: Record<string, ChampionBaseline> = {}
  for (const [key, rows] of grouped) {
    if (rows.length < MIN_CHAMPION_GAMES || new Set(rows.map((row) => row.puuid)).size < MIN_CHAMPION_PLAYERS) continue
    const stats = Object.fromEntries(SCORED_STATS.map((stat) => {
      const values = rows.map((row) => row[stat]).sort((a, b) => a - b)
      return [stat, [0.25, 0.5, 0.75].map((q) => values[Math.round((values.length - 1) * q)])]
    })) as Record<keyof StatLine, [number, number, number]>
    baselines[key] = { ...stats, sampleSize: rows.length }
  }
  return baselines
}
