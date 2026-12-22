'use strict'
/* Drives the reconstructed Discord window through a scripted demo and records it.
   Every card shown is the real Components V2 JSON that `npm run preview` writes.

   Usage: node record.js [full|short|teaser]
     full   — ~2:10, every surface, full captions
     short  — ~1:00, the story beats plus four commands
     teaser — ~0:30, sizzle cut, minimal captions

   Writes video/<cut>/*.webm and video/<cut>/marks.json, the exact head/tail
   trim points so encode.sh never has to guess. */

const { chromium } = require('playwright')
const path = require('path')
const fs = require('fs')

const CUT = process.argv[2] || 'full'
const W = 1600, H = 900
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

/* ------------------------------------------------------------------ cuts */
const CUTS = {
  full: {
    pace: 1, type: 58, think: 760, capLead: 1500,
    intro: 4200, outro: [4600, 5200], captions: true,
    report: { cap: 2700, land: 3000, scrolls: [2400, 2600] },
    alerts: [['pentakill', 2300], ['server-record', 2500], ['milestone', 2300], ['rank-up', 2500]],
    recap: { cap: 2500, hold: 3400 },
    interlude: 3400,
    commands: 'all',
    awards: { cap: 2500, hold: 3600, scroll: 2600 },
  },
  short: {
    pace: 1, type: 26, think: 380, capLead: 650,
    intro: 2600, outro: [2600, 3400], captions: true,
    report: { cap: 1700, land: 2400, scrolls: [1800] },
    alerts: [['pentakill', 1500], ['server-record', 1600]],
    recap: { cap: 1200, hold: 2200 },
    interlude: 0,
    commands: ['rate', 'profile', 'stack', 'duo-board', 'leaderboard', 'records'],
    awards: { cap: 1300, hold: 2400, scroll: 0 },
  },
  teaser: {
    pace: 1, type: 18, think: 260, capLead: 0,
    intro: 2400, outro: [0, 3400], captions: true,
    report: { cap: 0, land: 2200, scrolls: [1800] },
    alerts: [['pentakill', 1400], ['server-record', 1400]],
    recap: { cap: 0, hold: 0 },
    interlude: 0,
    commands: ['stack', 'leaderboard', 'rate'],
    awards: { cap: 0, hold: 2600, scroll: 0 },
  },
}

const CMD = {
  rate: ['/rate', 'rate', ['/rate', 'Why the score is the score',
    'Every number comes from the stored match — no Riot call.'], 300],
  profile: ['/profile', 'profile', ['/profile', 'A player, over time',
    'Champion pool, strongest areas, peak rank and earned milestones.'], 320],
  stack: ['/stack', 'stack', ['/stack', 'Five-stack, lineup first',
    "Best game together, real objectives, and that lineup's own milestones."], 340],
  'duo-board': ['/duo', 'duo-board', ['/duo', 'Who plays well together',
    'Pairs below an even record are counted but never listed — there is no worst duo.'], 0],
  leaderboard: ['/leaderboard', 'leaderboard', ['/leaderboard', 'Seven days of ranked games',
    'One leader per stat — MVPs, vision, CS/min, assists.'], 0],
  'squad-table': ['/squad', 'squad-table', ['/squad', 'Everyone tracked here',
    'Ranked games played together, ordered by games played.'], 0],
  spotlight: ['/spotlight', 'spotlight', ['/spotlight', 'Game of the Week',
    'The best single game anyone had in the last seven days.'], 0],
  records: ['/records', 'records', ['/records', 'The hall of fame',
    'Seven best-single-game records, three career totals. None of them a worst.'], 260],
}
const ALL_COMMANDS = ['rate', 'profile', 'stack', 'duo-board', 'leaderboard',
  'squad-table', 'spotlight', 'records']

const AC = [
  ['/rate', "Explain your last game's score"],
  ['/profile', 'Your champions, records and peak rank'],
  ['/records', 'The server hall of fame'],
  ['/recap', 'Replay the last session'],
]

;(async () => {
  const C = CUTS[CUT]
  if (!C) throw new Error('unknown cut: ' + CUT + ' (full|short|teaser)')
  const OUTDIR = path.join(__dirname, 'video', CUT)
  fs.rmSync(OUTDIR, { recursive: true, force: true })

  const browser = await chromium.launch({ args: ['--force-device-scale-factor=1'] })
  const ctx = await browser.newContext({
    viewport: { width: W, height: H },
    recordVideo: { dir: OUTDIR, size: { width: W, height: H } },
    reducedMotion: 'no-preference',
  })
  const page = await ctx.newPage()
  const vStart = Date.now()                       // video timeline origin
  const at = () => (Date.now() - vStart) / 1000
  const marks = {}

  await page.goto('file://' + path.join(__dirname, 'demo.html'))
  await page.waitForTimeout(1500)

  const D = (fn, ...a) => page.evaluate(fn, ...a)

  /* warm every remote image off-camera so no card pops in half-drawn */
  await D(async () => {
    D.reset()
    for (const k of D.surfaces()) D.post(k)
    await D.images()
    D.reset()
  })
  const broken = await D(() => D.brokenImages())
  if (broken.length) console.warn('BROKEN IMAGES:', broken)
  await page.waitForTimeout(250)

  /* -------------------------------------------------------------- helpers */
  const titleCard = async (html, ms, first = false) => {
    if (!ms) return
    await D((h) => D.title(h), html)
    if (first) marks.head = at()                  // video starts here
    await wait(ms)
    await D(() => D.hideTitle())
  }
  const caption = async (k, l, d = '') => {
    if (!C.captions) return
    await D(([k, l, d]) => D.caption(k, l, d), [k, l, d])
  }
  const uncaption = () => D(() => D.hideCaption())

  const typeCommand = async (cmd, ac) => {
    await D(() => D.setInput(''))
    let s = ''
    for (const ch of cmd) {
      s += ch
      await D(([t, items]) => {
        D.setInput(t)
        const hits = t === '/' ? items : items.filter((i) => i[0].startsWith(t))
        if (hits.length) D.autocomplete(hits.slice(0, 4)); else D.hideAutocomplete()
      }, [s, ac])
      await wait(C.type)
    }
    await wait(C.type * 6)
    await D(() => D.hideAutocomplete())
    await D((c) => D.setInput('', { chip: c }), cmd)
    await wait(C.type * 4)
  }

  const runCommand = async (key, { read, scroll = 0 }) => {
    const [cmd, surface, cap, defScroll] = CMD[key]
    const ac = AC.some((a) => a[0] === cmd) ? AC : [[cmd, cap[2].slice(0, 44)]]
    const leadIn = C.captions && C.capLead > 0
    if (leadIn) { await caption(...cap); await wait(C.capLead) }
    await typeCommand(cmd, ac)
    await D(() => D.clearInput())
    await D((c) => D.postCommand(c), cmd)
    await wait(C.think / 3)
    await D(() => D.thinking())
    await wait(C.think)
    await D(() => D.clearThinking())
    await D((s) => D.post(s), surface)
    await wait(300)
    await D(() => D.frameLast())
    if (leadIn) { await wait(600); await uncaption(); await wait(read) }
    else if (C.captions) { await caption(...cap); await wait(read); await uncaption() }
    else { await wait(200 + read) }
    const px = scroll === -1 ? 0 : (scroll || defScroll)
    if (px) { await D((p) => D.scrollBy(p), px); await wait(1400) }
  }

  /* ============================== 1. open ============================== */
  await titleCard(`
    <div class="kicker">TypeScript · discord.js · Postgres</div>
    <h1>Rift Recap</h1>
    <p>A Discord bot that watches your friend group's ranked League games<br>
       and hypes up how everyone played, like an esports caster.</p>`, C.intro, true)
  await wait(C.captions ? 400 : 200)

  /* ====================== 2. a game ends, unprompted ==================== */
  if (C.report.cap) {
    await caption('No command needed', 'A ranked game ends',
      'The poller finds it, scores all five players and posts the report on its own.')
    await wait(C.report.cap)
    await uncaption()
  }
  await D(() => D.post('squad-report'))
  await wait(600)
  await D(() => D.frameLast())
  await wait(C.report.land)
  for (const hold of C.report.scrolls) { await D(() => D.scrollBy(380)); await wait(hold) }

  /* ====================== 3. the alerts that game earns ================= */
  if (C.alerts.length) {
    if (C.captions && C.capLead) {
      await caption('Alerts reply to the report', 'Something worth shouting about',
        'Pentakills, server records, milestones and promotions each get their own card.')
      await wait(C.capLead + 600)
      await uncaption()
    }
    for (const [surface, hold] of C.alerts) {
      await D((s) => D.post(s, { reply: '⚔️ THE FIVE · WIN' }), surface)
      await wait(300)
      await D(() => D.frameLast())
      await wait(hold)
    }
  }

  /* ============================ 4. session recap ======================== */
  if (C.recap.hold) {
    if (C.recap.cap) {
      await caption('90 minutes after the last game', 'The night gets a recap',
        'Games are grouped into a session, with a Carry of the Night.')
      await wait(C.recap.cap)
      await uncaption()
    }
    await D(() => D.post('session-recap'))
    await wait(400); await D(() => D.frameLast()); await wait(C.recap.hold)
  }

  /* ========================= 5. the slash commands ====================== */
  await titleCard(`
    <div class="kicker">Nine slash commands</div>
    <h2>Everything else is on demand</h2>
    <p>Every command reads Postgres only — never Riot — so they answer instantly.</p>`, C.interlude)

  const list = C.commands === 'all' ? ALL_COMMANDS : C.commands
  const reads = { full: 2900, short: 2200, teaser: 2000 }[CUT]
  for (const key of list) {
    await runCommand(key, { read: reads, scroll: CUT === 'full' ? 0 : -1 })
    if (CUT === 'full' && key === 'stack') { await D(() => D.press('Next')); await wait(1100) }
    if (CUT === 'short' && key === 'stack') { await D(() => D.press('Next')); await wait(800) }
    if (CUT === 'full' && key === 'duo-board') {
      await D(() => D.post('duo-detail')); await wait(400)
      await D(() => D.frameLast()); await wait(3000)
    }
  }

  /* ========================== 6. the Sunday post ======================== */
  if (C.awards.cap) {
    await caption('Sunday, 18:00', 'Weekly awards post themselves',
      'An award with no positive candidate is simply left out.')
    await wait(C.awards.cap)
    await uncaption()
  }
  await D(() => D.post('weekly-awards'))
  await wait(400); await D(() => D.frameLast()); await wait(C.awards.hold)
  if (C.awards.scroll) { await D(() => D.scrollBy(300)); await wait(C.awards.scroll) }

  /* ============================== 7. close ============================== */
  await titleCard(`
    <div class="kicker">The rule the bot is built on</div>
    <h2>Honour, never shame</h2>
    <p>Every badge, alert and award is positive. No worst-player callout,<br>
       no loss streaks, no LP-lost posts. The MVP is named;<br>
       nobody else's placement is framed as a ranking.</p>`, C.outro[0])

  const lastMs = C.outro[1]
  await D((h) => D.title(h), `
    <h2>How it's built</h2>
    <div class="grid">
      <div><b>Riot client</b></div><div>hand-written on native fetch</div>
      <div><b>Rate limiting</b></div><div>hand-written sliding window, per routing value</div>
      <div><b>Scheduling</b></div><div>hand-written min-heap, no job queue</div>
      <div><b>Scoring</b></div><div>role-weighted, against all ten players in the lobby</div>
      <div><b>Surfaces</b></div><div>Discord Components V2, never a rendered image</div>
      <div><b>Storage</b></div><div>Postgres + Prisma 7, every match kept raw</div>
    </div>`)
  await wait(lastMs)
  marks.tail = at()                                // video ends here, card still up
  await wait(250)

  await ctx.close()
  await browser.close()

  const file = fs.readdirSync(OUTDIR).find((f) => f.endsWith('.webm'))
  marks.cut = CUT
  marks.length = +(marks.tail - marks.head).toFixed(2)
  fs.writeFileSync(path.join(OUTDIR, 'marks.json'), JSON.stringify(marks, null, 2))
  console.log(`[${CUT}] ${path.join(OUTDIR, file)} ` +
    `${(fs.statSync(path.join(OUTDIR, file)).size / 1e6).toFixed(1)}MB ` +
    `| head ${marks.head.toFixed(2)}s tail ${marks.tail.toFixed(2)}s => ${marks.length}s`)
})()
