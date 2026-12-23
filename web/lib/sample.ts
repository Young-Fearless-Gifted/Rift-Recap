import type { Board } from './board.ts'

/** Made up, for the public front page. No real player or server is in it. */
export const SAMPLE: Board = {
  name: 'Example Server',
  discordUrl: null,
  awardsAt: null,
  spotlight: {
    player: 'Sample Jungler', champion: 'Vi', score: '9.1',
    detail: '6 objective takedowns · Ranked Flex', playedAt: '2026-12-19T20:00:00Z', reportUrl: null,
  },
  leaders: [
    { label: 'Most MVPs', player: 'Sample Mid', value: '4 MVPs', champion: 'Ahri', playedAt: null },
    { label: 'Biggest Damage Share', player: 'Sample Bot', value: '38% of team damage', champion: 'Jinx', playedAt: '2026-12-18T20:00:00Z' },
    { label: 'Highest Vision Score', player: 'Sample Support', value: '94 vision', champion: 'Thresh', playedAt: '2026-12-19T20:00:00Z' },
    { label: 'Most Assists', player: 'Sample Support', value: '27 assists', champion: 'Thresh', playedAt: '2026-12-17T20:00:00Z' },
  ],
  moments: [
    { id: 'm6', number: 6, title: 'Leave Me Alone', color: '#ff7f27', gold: false, line: '6 solo kills', player: 'Sample Mid', champion: 'Ahri', detail: '12/4/6 · Ranked Solo/Duo', playedAt: '2026-12-19T20:00:00Z', times: 1 },
    { id: 'm5', number: 5, title: 'Everywhere', color: '#c8bfe7', gold: false, line: '27 assists', player: 'Sample Support', champion: 'Thresh', detail: '1/5/27 · Ranked Flex', playedAt: '2026-12-17T20:00:00Z', times: 2 },
    { id: 'm4', number: 4, title: 'History', color: '#fff200', gold: true, line: 'Highest performance score: 9.4', player: 'Sample Jungler', champion: 'Vi', detail: '11/2/14 · Ranked Flex', playedAt: '2026-12-10T20:00:00Z', times: 1 },
    { id: 'm3', number: 3, title: 'Menace', color: '#ed1c24', gold: false, line: '16 kills', player: 'Sample Mid', champion: 'Ahri', detail: '16/6/5 · Ranked Solo/Duo', playedAt: '2026-12-09T20:00:00Z', times: 1 },
    { id: 'm2', number: 2, title: 'Untouchable', color: '#00a2e8', gold: false, line: 'Won without dying', player: 'Sample Bot', champion: 'Jinx', detail: '9/0/8 · Normal Draft', playedAt: '2026-12-08T20:00:00Z', times: 1 },
  ],
  unearned: [{ title: 'Pentakill', how: 'Get a pentakill' }],
  records: [
    { label: 'Most ranked games', career: true, held: { player: 'Sample Mid', value: '62', champion: null, setAt: '2026-12-19T20:00:00Z' } },
    { label: 'Most MVPs', career: true, held: { player: 'Sample Mid', value: '12', champion: null, setAt: '2026-12-19T20:00:00Z' } },
    { label: 'Longest win streak', career: true, held: { player: 'Sample Jungler', value: '7', champion: null, setAt: '2026-12-12T20:00:00Z' } },
    { label: 'Highest performance score', career: false, held: { player: 'Sample Jungler', value: '9.4', champion: 'Vi', setAt: '2026-12-10T20:00:00Z' } },
    { label: 'Most kills in a game', career: false, held: { player: 'Sample Bot', value: '19', champion: 'Jinx', setAt: '2026-12-08T20:00:00Z' } },
    { label: 'Most assists in a game', career: false, held: { player: 'Sample Support', value: '29', champion: 'Thresh', setAt: '2026-12-11T20:00:00Z' } },
    { label: 'Most champion damage', career: false, held: { player: 'Sample Mid', value: '58,214', champion: 'Ahri', setAt: '2026-12-14T20:00:00Z' } },
    { label: 'Highest vision score', career: false, held: { player: 'Sample Support', value: '118', champion: 'Thresh', setAt: '2026-12-13T20:00:00Z' } },
    { label: 'Highest CS/min', career: false, held: { player: 'Sample Bot', value: '9.6', champion: 'Jinx', setAt: '2026-12-09T20:00:00Z' } },
    { label: 'Most objective takedowns', career: false, held: null },
  ],
  players: [
    {
      anchor: 'card-sample-mid', name: 'Sample Mid', tag: 'DEMO', champion: 'Ahri', title: { label: 'Menace', color: '#ed1c24' }, quote: 'mid gap', role: 'Mid', rank: 'Gold I',
      games: 62, wins: 34, losses: 28, mvps: 12, records: ['Most ranked games', 'Most MVPs', 'Most champion damage'],
      champions: [{ name: 'Ahri', games: 31 }, { name: 'Orianna', games: 14 }, { name: 'Viktor', games: 9 }],
      best: { score: '8.9', champion: 'Ahri', playedAt: '2026-12-14T20:00:00Z' },
      badges: [{ emoji: '🔥', label: 'Big Damage', count: 11 }, { emoji: '💰', label: 'Clean Farm', count: 6 }],
      next: [{ label: 'Win on 10 champions', have: 8, need: 10 }, { label: 'Play 100 ranked games', have: 62, need: 100 }],
      opggUrl: null,
    },
    {
      anchor: 'card-sample-jungler', name: 'Sample Jungler', tag: 'DEMO', champion: 'Vi', title: null, quote: null, role: 'Jungle', rank: 'Gold III',
      games: 48, wins: 27, losses: 21, mvps: 11, records: ['Longest win streak', 'Highest performance score'],
      champions: [{ name: 'Vi', games: 22 }, { name: 'Sejuani', games: 12 }, { name: 'LeeSin', games: 7 }],
      best: { score: '9.4', champion: 'Vi', playedAt: '2026-12-10T20:00:00Z' },
      badges: [{ emoji: '🎯', label: 'Objective Control', count: 13 }, { emoji: '🛡', label: 'Frontline', count: 4 }],
      next: [{ label: 'Play 50 ranked games', have: 48, need: 50 }, { label: 'Get 25 MVPs', have: 11, need: 25 }],
      opggUrl: null,
    },
    {
      anchor: 'card-sample-support', name: 'Sample Support', tag: 'DEMO', champion: 'Thresh', title: { label: 'Everywhere', color: '#c8bfe7' }, quote: 'you’re welcome', role: 'Support', rank: 'Platinum IV',
      games: 41, wins: 23, losses: 18, mvps: 4, records: ['Most assists in a game', 'Highest vision score'],
      champions: [{ name: 'Thresh', games: 25 }, { name: 'Nautilus', games: 9 }, { name: 'Lulu', games: 5 }],
      best: { score: '8.6', champion: 'Thresh', playedAt: '2026-12-11T20:00:00Z' },
      badges: [{ emoji: '👁', label: 'Vision Control', count: 18 }, { emoji: '🤝', label: 'In the Fight', count: 7 }],
      next: [{ label: 'Play 50 ranked games', have: 41, need: 50 }, { label: 'Get 5 MVPs', have: 4, need: 5 }],
      opggUrl: null,
    },
    {
      anchor: 'card-sample-bot', name: 'Sample Bot', tag: 'DEMO', champion: 'Jinx', title: null, quote: null, role: 'Bot', rank: 'Gold II',
      games: 36, wins: 19, losses: 17, mvps: 6, records: ['Most kills in a game', 'Highest CS/min'],
      champions: [{ name: 'Jinx', games: 19 }, { name: 'Caitlyn', games: 11 }, { name: 'Jhin', games: 4 }],
      best: { score: '8.8', champion: 'Jinx', playedAt: '2026-12-08T20:00:00Z' },
      badges: [{ emoji: '💰', label: 'Clean Farm', count: 9 }, { emoji: '🔥', label: 'Big Damage', count: 7 }],
      next: [{ label: 'Play 50 ranked games', have: 36, need: 50 }, { label: 'Get 10 MVPs', have: 6, need: 10 }],
      opggUrl: null,
    },
  ],
  duos: [
    { players: ['Sample Bot', 'Sample Support'], champions: ['Jinx', 'Thresh'], games: 22, wins: 14, losses: 8, crowned: true },
    { players: ['Sample Mid', 'Sample Jungler'], champions: ['Ahri', 'Vi'], games: 26, wins: 14, losses: 12, crowned: false },
  ],
  games: [
    {
      id: 'sample-1', win: true, fiveStack: false, queue: 'Ranked Flex', playedAt: '2026-12-19T20:00:00Z', reportUrl: null,
      players: [
        { name: 'Sample Jungler', champion: 'Vi', mvp: true },
        { name: 'Sample Mid', champion: 'Ahri', mvp: false },
        { name: 'Sample Support', champion: 'Thresh', mvp: false },
      ],
    },
    {
      id: 'sample-2', win: true, fiveStack: false, queue: 'Ranked Solo/Duo', playedAt: '2026-12-18T20:00:00Z', reportUrl: null,
      players: [
        { name: 'Sample Bot', champion: 'Jinx', mvp: true },
        { name: 'Sample Support', champion: 'Nautilus', mvp: false },
      ],
    },
  ],
}
