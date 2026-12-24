/**
 * Made up: one of everything the bot can post or answer with, for looking at it
 * without a database. `npm run preview` writes them in words and draws the
 * pictures, and the README and the demo videos are made from those.
 */
import type {
  CardEditorView, HighlightView, MomentView, ProfileView, RoadView, SessionRecapView, SquadReportView, StackView, WeeklyAwardsView,
  WrappedView,
} from '../../src/discord/embeds.ts'
import { COLORS, championName, opggProfileUrl } from '../../src/discord/render/tokens.ts'
import { nextRungs } from '../../src/features/alertRules.ts'
import type { DuoCard } from '../../src/features/duo.ts'
import type { LastGame } from '../../src/features/lastGame.ts'
import { MOMENTS, MOMENT_KEYS, momentLine, type MomentKey } from '../../src/features/momentRules.ts'
import type { RankUpCard } from '../../src/features/rankUp.ts'
import type { RecordHolder } from '../../src/features/records.ts'
import { DONNIE_QUOTES, roadStats, roadTo, soloForm } from '../../src/features/roadRules.ts'
import { BADGES, MVP } from '../../src/matches/badges.ts'

const honor = (kind: MomentKey) => ({ label: MOMENTS[kind].title, color: MOMENTS[kind].color })
const hoursAgo = (hours: number): Date => new Date(Date.now() - hours * 3_600_000)

/** Five of them in Ranked 5s, and a long way down before they won it. */
export const comebackReport: SquadReportView = {
  queueId: 710, win: true, durationS: 1_844, size: 5, placement: null, heading: 'THE FIVE',
  line: 'They came back from 9 kills and 4,300 gold down at 18 minutes, taking 17 of the last 20 kills.',
  lead: [
    0, -20, 60, -140, -420, -380, -760, -900, -1_350, -1_200, -1_700, -2_150, -2_000, -2_600, -3_100, -2_900, -3_600, -4_000,
    -4_300, -3_700, -2_900, -2_300, -1_100, -300, 700, 1_600, 2_900, 3_300, 4_700, 5_400, 6_800,
  ],
  teamCard: { title: MOMENTS.COMEBACK.title, names: ['mimumashin', 'fumu', 'bibi', 'notkael', 'Graupel'] },
  goal: { wins: 4, target: 5 },
  teamKills: 27, teamDeaths: 16, teamAssists: 31, dragons: 3, barons: 2, towers: 9, heralds: 1,
  members: [
    { gameName: 'mimumashin', tagLine: 'NA1', champion: 'Fiora', role: 'TOP', kills: 9, deaths: 4, assists: 4, isMvp: true, honor: MVP, line: '6 solo kills', frame: null, damageShare: 0.31, killParticipation: 0.48, csPerMinute: 7.4, visionScore: 15 },
    { gameName: 'fumu', tagLine: 'aeri', champion: 'Hecarim', role: 'JUNGLE', kills: 4, deaths: 2, assists: 7, isMvp: false, honor: honor('THIEF'), line: '1 objective stolen', frame: 'JESTER', damageShare: 0.14, killParticipation: 0.41, csPerMinute: 5.2, visionScore: 21 },
    { gameName: 'bibi', tagLine: 'NA0', champion: 'Ahri', role: 'MIDDLE', kills: 11, deaths: 3, assists: 2, isMvp: false, honor: BADGES.DAMAGE_DEALER, line: '29% of the damage', frame: null, damageShare: 0.29, killParticipation: 0.62, csPerMinute: 7.9, visionScore: 18 },
    { gameName: 'notkael', tagLine: 'kale', champion: 'Aphelios', role: 'BOTTOM', kills: 3, deaths: 2, assists: 8, isMvp: false, honor: BADGES.FARM_LORD, line: '8.1 CS a minute', frame: null, damageShare: 0.2, killParticipation: 0.41, csPerMinute: 8.1, visionScore: 24 },
    { gameName: 'Graupel', tagLine: '11037', champion: 'Rell', role: 'UTILITY', kills: 0, deaths: 5, assists: 10, isMvp: false, honor: BADGES.VISION_KING, line: '52 vision score', frame: null, damageShare: 0.06, killParticipation: 0.37, csPerMinute: 1.1, visionScore: 52 },
  ],
}

/** An ARAM that got away from them, with no vision, farm or graph to show. */
export const aramReport: SquadReportView = {
  queueId: 450, win: false, durationS: 1_151, size: 3, placement: null, heading: 'TRIO',
  line: 'bibi did 34% of the damage.', lead: null, teamCard: null, goal: null,
  teamKills: 41, teamDeaths: 48, teamAssists: 77, dragons: 0, barons: 0, towers: 2, heralds: 0,
  members: [
    { gameName: 'bibi', tagLine: 'NA0', champion: 'Ziggs', role: null, kills: 14, deaths: 9, assists: 19, isMvp: true, honor: MVP, line: '80% of the kills', frame: null, damageShare: 0.34, killParticipation: 0.8, csPerMinute: 4.1, visionScore: 0 },
    { gameName: 'fumu', tagLine: 'aeri', champion: 'Sona', role: null, kills: 4, deaths: 11, assists: 27, isMvp: false, honor: BADGES.PLAYMAKER, line: '76% of the kills', frame: 'JESTER', damageShare: 0.17, killParticipation: 0.76, csPerMinute: 1.2, visionScore: 0 },
    { gameName: 'Graupel', tagLine: '11037', champion: 'Leona', role: null, kills: 3, deaths: 12, assists: 24, isMvp: false, honor: BADGES.FRONTLINE, line: '46k damage soaked', frame: null, damageShare: 0.09, killParticipation: 0.66, csPerMinute: 1, visionScore: 0 },
  ],
}

/** A night three of them were on, some of it in a mode they typed in themselves. */
export const nightRecap: SessionRecapView = {
  games: 9, wins: 6, friends: 3,
  startedAt: new Date('2026-12-05T03:10:00Z'), endedAt: new Date('2026-12-05T07:15:00Z'),
  players: [
    { gameName: 'fumu', games: 5, isCarry: true, champions: ['Sona', 'Nami'], best: { champion: 'Sona', kills: 2, deaths: 1, assists: 28 }, honor: honor('GUARDIAN'), line: 'Saved an ally 7 times', frame: 'JESTER' },
    { gameName: 'bibi', games: 5, isCarry: false, champions: ['Ekko', 'Ahri'], best: { champion: 'Ekko', kills: 14, deaths: 0, assists: 7 }, honor: honor('UNTOUCHABLE'), line: 'Won without dying', frame: null },
    { gameName: 'Graupel', games: 2, isCarry: false, champions: ['Kled'], best: { champion: 'Kled', kills: 7, deaths: 4, assists: 9 }, honor: null, line: '27% of the damage', frame: null },
  ],
  stacks: [
    { names: ['bibi', 'fumu', 'Graupel'], games: 5, wins: 3, queueIds: [2400, 480] },
    { names: ['bibi', 'fumu'], games: 3, wins: 2, queueIds: [420] },
  ],
  log: [],
  story: 'bibi and fumu came back from 11 kills and 5,200 gold down at 22 minutes.',
  cards: [{ kind: 'GUARDIAN', number: 83, gameName: 'fumu' }, { kind: 'UNTOUCHABLE', number: 84, gameName: 'bibi' }],
  goal: { wins: 5, target: 5 },
  gameLinks: [],
}

/** A night somebody played on their own. */
export const soloRecap: SessionRecapView = {
  ...nightRecap,
  games: 4, wins: 3, friends: 1, stacks: [], goal: null, story: 'bibi’s team took 9 kills in a row from 21:40.',
  players: [{ ...nightRecap.players[1]!, games: 4 }],
  cards: nightRecap.cards.slice(1),
  log: [
    { champion: 'Ahri', kills: 6, deaths: 4, assists: 9, win: true }, { champion: 'Ekko', kills: 14, deaths: 0, assists: 7, win: true },
    { champion: 'Ekko', kills: 8, deaths: 7, assists: 5, win: false }, { champion: 'Ahri', kills: 9, deaths: 3, assists: 11, win: true },
  ],
}

export const weekAwards: WeeklyAwardsView = {
  since: new Date('2026-11-30T02:00:00Z'), until: new Date('2026-12-07T02:00:00Z'),
  awards: [
    { key: 'BEST_SINGLE_GAME', subject: 'bibi', value: '8.8 score, 14/0/7 on Ekko', champion: 'Ekko' },
    { key: 'MOST_MVPS', subject: 'notkael', value: '4 MVPs', champion: 'Aphelios' },
    { key: 'BIGGEST_LP_CLIMB', subject: 'fumu', value: '+88 LP', champion: 'Sona' },
    { key: 'MOST_IMPROVED', subject: 'Graupel', value: '+0.8 average score', champion: 'Kled' },
    { key: 'CROWD_FAVORITE', subject: 'mimumashin', value: '5 reactions for Four Down', champion: 'Fiora' },
    { key: 'DUO_OF_THE_WEEK', subject: 'bibi + notkael', value: '6–3 together', champion: 'Ekko', partner: 'Aphelios' },
  ],
  also: ['ODD EYE CIRCLE'],
  goal: { wins: 6, target: 5 },
}

/** Newest first, one line a game: the champion, whether it was won, and the KDA. */
const played = (...games: readonly (readonly [string, boolean, number, number, number])[]) =>
  games.map(([champion, win, kills, deaths, assists], n) => ({
    champion, win, kills, deaths, assists, score: 7.1 - n / 2, startedAt: hoursAgo((n + 1) * 2),
  }))
type Road = Omit<RoadView, 'games'> & { games: ReturnType<typeof played> }

const supportGames = played(
  ['Sona', true, 2, 1, 28], ['Sona', true, 1, 3, 19], ['Nami', true, 0, 2, 22], ['Riven', false, 6, 7, 4], ['Sona', true, 3, 4, 17],
  ['Nami', true, 1, 5, 24],
)
export const road: Road = {
  gameName: 'fumu', tagLine: 'aeri', owner: 'fumu', champion: 'Sona', skin: 0, title: null, frame: 'JESTER', quote: null,
  goal: 'EMERALD', voice: null,
  road: roadTo('EMERALD', [
    { tier: 'PLATINUM', division: 'III', lp: 40, capturedAt: hoursAgo(9 * 24) },
    { tier: 'PLATINUM', division: 'I', lp: 63, capturedAt: hoursAgo(1) },
  ]),
  form: soloForm([...supportGames].reverse()),
  games: supportGames.slice(0, 5),
  opggUrl: opggProfileUrl('fumu', 'aeri'),
}

const midGames = played(
  ['Ashe', true, 9, 2, 7], ['Ashe', true, 8, 3, 8], ['Yasuo', true, 7, 4, 9], ['Malzahar', false, 6, 5, 10], ['Yasuo', true, 5, 6, 11],
  ['Yasuo', true, 4, 7, 12],
)
export const donnie: Road = {
  gameName: 'Sample Donnie', tagLine: 'DEMO', owner: 'Donnie', champion: 'Yasuo', skin: 0, title: null, frame: null,
  quote: DONNIE_QUOTES.intro, goal: 'GOLD', voice: DONNIE_QUOTES,
  road: roadTo('GOLD', [
    { tier: 'SILVER', division: 'II', lp: 81, capturedAt: hoursAgo(9 * 24) },
    { tier: 'SILVER', division: 'I', lp: 58, capturedAt: hoursAgo(1) },
  ], 'SILVER'),
  form: soloForm([...midGames].reverse()),
  games: midGames.slice(0, 5),
  opggUrl: opggProfileUrl('Sample Donnie', 'DEMO'),
}

export const rankUp: RankUpCard = {
  gameName: 'fumu', champion: 'Sona', skin: 0, title: null, quote: null, frame: 'JESTER',
  rank: 'Platinum IV', tier: 'PLATINUM', newTier: true, from: 'Gold I', queue: 'Ranked Solo/Duo',
  stats: roadStats({ ...road.form, games: 41, wins: 23, bestStreak: 5, ally: { champion: 'Sona', wins: 14, losses: 8 } }),
  steps: roadTo('EMERALD', [{ tier: 'PLATINUM', division: 'IV', lp: 12, capturedAt: hoursAgo(1) }])!.steps,
}

export const momentDrop: MomentView = {
  gameName: 'bibi', champion: 'Ekko', kind: 'UNTOUCHABLE', line: momentLine({ kind: 'UNTOUCHABLE', value: 21, record: null }),
  number: 84, times: 2, kills: 14, deaths: 0, assists: 7, queueId: 420, pictureUrl: 'https://rift-recap.example/card/sample',
}

export const profile: ProfileView = {
  gameName: 'fumu', tagLine: 'aeri', title: 'GUARDIAN', champion: 'Sona', skin: 0, frame: 'JESTER', quote: 'one more game',
  rank: 'Platinum IV · 12 LP',
  collection: MOMENT_KEYS.map((kind) => ({
    kind, count: { HISTORY: 3, THIEF: 1, GUARDIAN: 3, COMEBACK: 1, LIFELINE: 2, EVERYWHERE: 3, NIGHT_LIGHT: 1 }[kind as string] ?? 0,
  })),
  quests: nextRungs({ games: 88, mvps: 4, championsWonOn: 14 }),
  opggUrl: opggProfileUrl('fumu', 'aeri'),
}

export const lastGame: LastGame = {
  gameName: 'fumu', frame: 'JESTER', champion: 'Sona', role: 'UTILITY', win: true, kills: 2, deaths: 1, assists: 28, score: 8.4,
  isMvp: true, queueId: 420, durationS: 2_004,
  standouts: [
    { value: '88%', label: 'of the kills', did: 'was in on 88% of the kills' },
    { value: '71', label: 'vision score', did: 'reached 71 vision score' },
  ],
  card: { kind: 'GUARDIAN', number: 83 }, quest: null,
}

export const duo: DuoCard = {
  names: ['bibi', 'fumu'], games: 24, wins: 15, losses: 9, avgScore: 6.4, crowned: true,
  combo: { champions: ['Ekko', 'Sona'], games: 9, wins: 7 },
  best: {
    queueId: 420, startedAt: new Date('2026-12-05T04:30:00Z'), avgScore: 8.1,
    players: [{ champion: 'Ekko', kda: '14/0/7' }, { champion: 'Sona', kda: '2/1/28' }],
  },
}

export const stack: StackView = {
  games: 21, wins: 12, losses: 9, avgScore: 6.2, page: 0, totalLineups: 3, minGamesToCrown: 3, bestRun: 4,
  totals: { kills: 251, deaths: 270, assists: 406, objectives: 108, vision: 1_675, hours: 11 },
  bestFive: {
    names: ['mimumashin', 'fumu', 'bibi', 'notkael', 'Graupel'], games: 11, wins: 7, losses: 4, avgScore: 6.2, hours: 5.6, bestRun: 4,
    lastPlayedAt: new Date('2026-12-04T02:11:00Z'), crowned: true,
    milestones: { earned: ['10 games together', '5 wins together', '3 wins in a row'], next: '7 of 10 wins together' },
    featuredGame: {
      win: true, avgScore: 7.4, startedAt: new Date('2026-12-04T02:11:00Z'), durationS: 1_938, queueId: 440, mvpName: 'mimumashin',
      objectives: { kills: 29, dragons: 3, barons: 1, heralds: 1, towers: 8 },
      players: [
        { gameName: 'mimumashin', champion: 'Fiora', role: 'TOP', isMvp: true, kda: '11/3/4' },
        { gameName: 'fumu', champion: 'MonkeyKing', role: 'JUNGLE', kda: '4/2/13' },
        { gameName: 'bibi', champion: 'Ezreal', role: 'MIDDLE', kda: '7/2/9' },
        { gameName: 'notkael', champion: 'Graves', role: 'BOTTOM', kda: '6/4/8' },
        { gameName: 'Graupel', champion: 'Rengar', role: 'UTILITY', kda: '1/5/17' },
      ],
    },
  },
}

const record = (key: RecordHolder['key'], gameName: string, value: number, champion: string | null = null): RecordHolder => ({
  key, puuid: gameName, gameName, value, champion, setAt: new Date('2026-12-04T02:11:00Z'),
})
export const records: readonly RecordHolder[] = [
  record('MOST_KILLS', 'bibi', 21, 'Ekko'), record('MOST_DAMAGE', 'mimumashin', 61_204, 'Mordekaiser'),
  record('HIGHEST_SCORE', 'fumu', 8.8, 'Sona'), record('MOST_ASSISTS', 'fumu', 31, 'Nami'),
  record('HIGHEST_VISION', 'Graupel', 142, 'Bard'), record('BEST_CS_PER_MIN', 'notkael', 9.4, 'Aphelios'),
  record('MOST_OBJECTIVES', 'notkael', 10, 'Yunara'), record('MOST_GAMES', 'fumu', 88), record('MOST_MVPS', 'bibi', 14),
  record('LONGEST_WIN_STREAK', 'notkael', 7),
]

export const year: WrappedView = {
  year: 2026, name: 'fumu', games: 214, hours: 108,
  stats: [
    { value: '112', label: 'wins' }, { value: '19', label: 'MVPs' }, { value: '31', label: 'moment cards' },
    { value: '6', label: 'wins in a row' }, { value: '38', label: 'champions' },
  ],
  champions: [{ champion: 'Sona', games: 61 }, { champion: 'Nami', games: 33 }, { champion: 'Riven', games: 21 }],
  highlights: [
    { title: 'Played most with', text: 'bibi · 72 games · 39–33' },
    { title: 'Best game', text: '2/1/28 on Sona · Dec 4' },
    { title: 'Rarest card', text: 'History · Record: 31 assists · Dec 4' },
  ],
  faces: [{ name: 'fumu', champion: 'Sona', skin: 0, frame: 'JESTER' }],
}

export const serverYear: WrappedView = {
  ...year, name: 'Example Server', games: 506, hours: 261,
  stats: [
    { value: '139', label: 'wins together' }, { value: '61', label: 'five-stacks' }, { value: '164', label: 'moment cards' },
    { value: '121', label: 'champions' },
  ],
  highlights: [
    { title: 'Best game', text: 'fumu · 2/1/28 on Sona · Dec 4' },
    { title: 'Rarest card', text: 'mimumashin · Pentakill · Took down all five · Oct 11' },
  ],
  faces: [
    { name: 'fumu', champion: 'Sona', skin: 0, frame: 'JESTER' }, { name: 'bibi', champion: 'Ekko', skin: 0, frame: null },
    { name: 'mimumashin', champion: 'Fiora', skin: 0, frame: null }, { name: 'notkael', champion: 'Aphelios', skin: 0, frame: 'CANDY' },
    { name: 'Graupel', champion: 'Kled', skin: 0, frame: null },
  ],
}

export const cardEditor: CardEditorView = {
  gameName: 'Sample Bot', tagLine: 'DEMO', title: 'MENACE', champion: 'Yasuo', skin: 1, quote: 'mid gap', frame: 'CAUTION',
  titles: ['UNTOUCHABLE', 'MENACE'], champions: ['Yasuo', 'Ashe', 'Malzahar'], frames: ['BLUE', 'CAUTION', 'GREEN'],
  skins: [{ num: 0, name: 'Classic' }, { num: 1, name: 'High Noon Yasuo' }, { num: 2, name: 'PROJECT: Yasuo' }],
}

/** What a game can earn besides a card. */
export const alerts: Readonly<Record<string, HighlightView>> = {
  pentakill: {
    emoji: '🔥', heading: 'PENTAKILL', detail: `**bibi** on ${championName('Ahri')} · 11 kills that game`, accent: COLORS.pentakill,
    champion: 'Ahri',
  },
  'quadra-kill': {
    emoji: '🔥', heading: 'QUADRA KILL', detail: `**notkael** on ${championName('Aphelios')} · 12 kills that game`,
    accent: COLORS.pentakill, champion: 'Aphelios',
  },
  'rank-up': {
    emoji: '🏆', heading: 'FUMU IS PLATINUM IV', detail: '**Gold I** → **Platinum IV** · Ranked Solo/Duo', accent: COLORS.rankUp,
  },
  'server-record': {
    emoji: '📜', heading: 'NEW SERVER RECORD', detail: '**notkael** · Most kills in a game: 17 · previous record: 14',
    accent: COLORS.record, champion: 'Aphelios',
  },
  milestone: {
    emoji: '🏅', heading: 'MILESTONE', accent: COLORS.milestone, champion: 'Ekko',
    detail:
      '**bibi** · Won on 10 champions\n🖼️ Unlocked the **Jester** frame. Put it on with `/card`\n' +
      '-# Next: Won on 20 champions',
  },
}
