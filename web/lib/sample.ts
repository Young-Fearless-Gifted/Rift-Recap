import type { Board } from './board.ts'

/** Made up, so the public page never shows a real player or a real server. */
export const SAMPLE: Board = {
  name: 'Example Server',
  spotlight: {
    player: 'Sample Jungler', champion: 'Vi', score: '9.1',
    detail: '6 objective takedowns · Ranked Flex', playedAt: '2026-12-19T20:00:00Z',
  },
  leaders: [
    { label: 'Most MVPs', player: 'Sample Mid', value: '4 MVPs', champion: 'Ahri', playedAt: null },
    { label: 'Biggest Damage Share', player: 'Sample Bot', value: '38% of team damage', champion: 'Jinx', playedAt: '2026-12-18T20:00:00Z' },
    { label: 'Highest Vision Score', player: 'Sample Support', value: '94 vision', champion: 'Thresh', playedAt: '2026-12-19T20:00:00Z' },
    { label: 'Most Assists', player: 'Sample Support', value: '27 assists', champion: 'Thresh', playedAt: '2026-12-17T20:00:00Z' },
  ],
  records: [
    { label: 'Most ranked games', player: 'Sample Mid', value: '62', champion: null, career: true, setAt: '2026-12-19T20:00:00Z' },
    { label: 'Most MVPs', player: 'Sample Jungler', value: '15', champion: null, career: true, setAt: '2026-12-19T20:00:00Z' },
    { label: 'Longest win streak', player: 'Sample Top', value: '7', champion: null, career: true, setAt: '2026-12-12T20:00:00Z' },
    { label: 'Highest performance score', player: 'Sample Jungler', value: '9.4', champion: 'Vi', career: false, setAt: '2026-12-10T20:00:00Z' },
    { label: 'Most kills in a game', player: 'Sample Bot', value: '19', champion: 'Jinx', career: false, setAt: '2026-12-08T20:00:00Z' },
    { label: 'Most champion damage', player: 'Sample Mid', value: '58,214', champion: 'Ahri', career: false, setAt: '2026-12-14T20:00:00Z' },
  ],
  squad: [
    { player: 'Sample Mid', tag: 'DEMO', champion: 'Ahri', role: 'Mid', rank: 'Gold I', games: 62, wins: 34, losses: 28, mvps: 12 },
    { player: 'Sample Jungler', tag: 'DEMO', champion: 'Vi', role: 'Jungle', rank: 'Platinum IV', games: 55, wins: 31, losses: 24, mvps: 15 },
    { player: 'Sample Support', tag: 'DEMO', champion: 'Thresh', role: 'Support', rank: 'Gold II', games: 48, wins: 27, losses: 21, mvps: 9 },
  ],
  duos: [
    { players: ['Sample Jungler', 'Sample Mid'], champions: ['Vi', 'Ahri'], games: 21, wins: 14, losses: 7, crowned: true },
    { players: ['Sample Bot', 'Sample Support'], champions: ['Jinx', 'Thresh'], games: 18, wins: 11, losses: 7, crowned: false },
  ],
}
