import type { NightPlayer, ReportMember, SessionRecapView, SquadReportView } from '../src/discord/embeds.ts'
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

export const reportMember = (overrides: Partial<ReportMember> = {}): ReportMember => ({
  gameName: 'fumu',
  tagLine: 'aeri',
  champion: 'Rengar',
  role: 'UTILITY',
  kills: 13,
  deaths: 6,
  assists: 16,
  isMvp: false,
  honor: null,
  line: null,
  frame: null,
  damageShare: 0.31,
  killParticipation: 0.66,
  csPerMinute: 1.2,
  visionScore: 54,
  ...overrides,
})

export const report = (overrides: Partial<SquadReportView> = {}): SquadReportView => ({
  queueId: 440,
  win: true,
  durationS: 1_954,
  size: 2,
  placement: null,
  teamKills: 44,
  teamDeaths: 21,
  teamAssists: 70,
  dragons: 3,
  barons: 1,
  towers: 9,
  heralds: 1,
  members: [
    reportMember({ isMvp: true, honor: { label: 'MVP', color: '#fff200' }, line: '54 vision score' }),
    reportMember({
      gameName: 'ODD EYE CIRCLE', tagLine: '678', champion: 'Lillia', role: 'JUNGLE', kills: 12, deaths: 4, assists: 13,
      honor: { label: 'Clean Farm', color: '#ffffff' }, line: '7.1 CS a minute', csPerMinute: 7.1, visionScore: 21,
    }),
  ],
  heading: 'DUO',
  line: 'They took 3 dragons and a Baron.',
  lead: null,
  teamCard: null,
  goal: null,
  ...overrides,
})

export const nightPlayer = (gameName: string, overrides: Partial<NightPlayer> = {}): NightPlayer => ({
  gameName,
  games: 3,
  isCarry: false,
  champions: ['Fiora'],
  best: { champion: 'Fiora', kills: 9, deaths: 2, assists: 8 },
  honor: null,
  line: '34% of the damage',
  frame: null,
  ...overrides,
})

export const night = (overrides: Partial<SessionRecapView> = {}): SessionRecapView => ({
  games: 3,
  wins: 2,
  friends: 1,
  startedAt: new Date(0),
  endedAt: new Date(1),
  players: [nightPlayer('a')],
  stacks: [],
  log: [],
  story: null,
  gameLinks: [],
  cards: [],
  goal: null,
  ...overrides,
})
