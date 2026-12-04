import type { MatchParticipant, MatchSummary } from '../src/riot/schemas.ts'

export function participant(overrides: Partial<MatchParticipant> = {}): MatchParticipant {
  return {
    puuid: 'p',
    championName: 'Jinx',
    kills: 0,
    deaths: 0,
    assists: 0,
    win: true,
    teamId: 100,
    teamPosition: 'BOTTOM',
    totalDamageDealtToChampions: 0,
    totalDamageTaken: 0,
    damageSelfMitigated: 0,
    visionScore: 0,
    totalMinionsKilled: 0,
    neutralMinionsKilled: 0,
    goldEarned: 0,
    dragonKills: 0,
    baronKills: 0,
    turretTakedowns: 0,
    pentaKills: 0,
    quadraKills: 0,
    ...overrides,
  }
}

const objectives = (
  overrides: Partial<Record<'baron' | 'dragon' | 'tower' | 'champion' | 'riftHerald', number>> = {},
): MatchSummary['info']['teams'][number]['objectives'] => ({
  baron: { kills: overrides.baron ?? 0 },
  dragon: { kills: overrides.dragon ?? 0 },
  tower: { kills: overrides.tower ?? 0 },
  champion: { kills: overrides.champion ?? 0 },
  riftHerald: { kills: overrides.riftHerald ?? 0 },
})

export function match(
  participants: readonly MatchParticipant[],
  overrides: Partial<MatchSummary['info']> = {},
): MatchSummary {
  const teams = [100, 200].map((teamId) => {
    const side = participants.filter((p) => p.teamId === teamId)
    return {
      teamId,
      win: side[0]?.win ?? teamId === 100,
      objectives: objectives({ champion: side.reduce((sum, p) => sum + p.kills, 0) }),
    }
  })

  return {
    metadata: { matchId: 'NA1_TEST' },
    info: {
      queueId: 420,
      gameCreation: 1_700_000_000_000,
      gameStartTimestamp: 1_700_000_000_000,
      gameDuration: 1_800,
      teams,
      participants: [...participants],
      ...overrides,
    },
  }
}
