'use strict'
/* Drives the reconstructed Discord window through a scripted demo and records it.
   Every message shown is the real Components V2 JSON that `npm run preview` writes.

   Usage: node record.js [full|short|teaser]
     full   — ~2:00, every surface, full captions
     short  — ~1:00, the story beats plus five commands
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
    intro: 4200, outro: [4600, 5600], captions: true,
    report: { cap: 2700, land: 4200, fold: 2800, cheers: 3 },
    alerts: [['moment', 3600], ['rank-up', 3400], ['server-record', 2300], ['milestone', 2600]],
    recap: { cap: 2500, hold: 4400 },
    interlude: 3400,
    commands: 'all',
    awards: { cap: 2500, hold: 4600 },
  },
  short: {
    pace: 1, type: 26, think: 380, capLead: 650,
    intro: 2600, outro: [2600, 3400], captions: true,
    report: { cap: 1700, land: 3000, fold: 1500, cheers: 2 },
    alerts: [['moment', 2400], ['rank-up', 2400]],
    recap: { cap: 1200, hold: 3000 },
    interlude: 0,
    commands: ['profile', 'road', 'mayhem', 'stack', 'records'],
    awards: { cap: 1300, hold: 3000 },
  },
  teaser: {
    pace: 1, type: 18, think: 260, capLead: 0,
    intro: 2400, outro: [0, 3400], captions: true,
    report: { cap: 0, land: 3000, fold: 0, cheers: 3 },
    alerts: [['moment', 2400]],
    recap: { cap: 0, hold: 2800 },
    interlude: 0,
    commands: ['road', 'profile'],
    awards: { cap: 0, hold: 3000 },
  },
}

/* the command as typed, the surface it answers with, and its caption */
const CMD = {
  rate: ['/rate', 'rate', ['/rate', 'Your last game', 'What you did best in it, and the build you ran.']],
  profile: ['/profile', 'profile', ['/profile', 'Your card, collection and quests', 'Finish a quest and it unlocks a frame for your card.']],
  road: ['/road', 'road', ['/road', 'How far to the next rank', 'It only looks up. A drop in LP gets no line.']],
  mayhem: ['/mayhem wins:3 losses:1', 'mayhem', ['/mayhem', 'For the mode Riot keeps to itself', 'Type in how it went, and it joins the night’s recap.']],
  stack: ['/stack', 'stack', ['/stack', 'Every five that has played together', 'With their best game, from Top to Support.']],
  duo: ['/duo', 'duo', ['/duo', 'Who plays well together', 'There is a best duo. There is no worst one.']],
  records: ['/records', 'records', ['/records', 'The numbers to beat', 'Every one of them is a best.']],
  wrapped: ['/wrapped', 'wrapped', ['/wrapped', 'The year in review', 'Yours any time, and the whole server’s on New Year’s Eve.']],
}
const ALL_COMMANDS = ['rate', 'profile', 'road', 'mayhem', 'stack', 'duo', 'records', 'wrapped']

const AC = [
  ['/rate', 'How your last game went'],
  ['/profile', 'Your card, your collection and your quests'],
  ['/road', 'How far you are from the next rank'],
  ['/recap', 'How the last night of games went'],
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

  const runCommand = async (key, { read }) => {
    const [cmd, surface, cap] = CMD[key]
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
  }

  /* ============================== 1. open ============================== */
  await titleCard(`
    <div class="kicker">A Discord bot for friends who play League</div>
    <h1>Rift Recap</h1>
    <p>It finds the games you play together and talks about<br>how everyone played, like an esports caster.</p>`, C.intro, true)
  await wait(C.captions ? 400 : 200)

  /* ====================== 2. a game ends, unprompted ==================== */
  if (C.report.cap) {
    await caption('No command needed', 'A game ends, and the report is there',
      'Ranked, ARAM, Arena, Swiftplay: any game two or more of you were in.')
    await wait(C.report.cap)
    await uncaption()
  }
  await D(() => D.post('squad-report'))
  await wait(600)
  await D(() => D.frameLast())
  await wait(600)
  for (let n = 1; n <= C.report.cheers; n++) { await D((c) => D.cheer(c), n); await wait(420) }
  await wait(C.report.land)
  if (C.report.fold) { await D(() => D.unfold()); await wait(C.report.fold) }

  /* ====================== 3. the alerts that game earns ================= */
  if (C.alerts.length) {
    if (C.captions && C.capLead) {
      await caption('Alerts reply to the report', 'Something worth shouting about',
        'A steal, a comeback or a pentakill earns a card you keep. So does a new rank.')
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
        'Everyone who played, and how each stack did.')
      await wait(C.recap.cap)
      await uncaption()
    }
    await D(() => D.post('session-recap'))
    await wait(400); await D(() => D.frameLast()); await wait(C.recap.hold)
  }

  /* ========================= 5. the slash commands ====================== */
  await titleCard(`
    <div class="kicker">Slash commands</div>
    <h2>Ask it anything</h2>
    <p>Commands read the bot’s own database,<br>so they never wait on Riot.</p>`, C.interlude)

  const list = C.commands === 'all' ? ALL_COMMANDS : C.commands
  const read = { full: 3000, short: 2300, teaser: 2300 }[CUT]
  for (const key of list) await runCommand(key, { read })

  /* ========================== 6. the Sunday post ======================== */
  if (C.awards.cap) {
    await caption('Sunday evening', 'The weekly awards',
      'One each, for the best thing you did all week.')
    await wait(C.awards.cap)
    await uncaption()
  }
  await D(() => D.post('weekly-awards'))
  await wait(400); await D(() => D.frameLast()); await wait(C.awards.hold)

  /* ============================== 7. close ============================== */
  await titleCard(`
    <div class="kicker">The rule it is built on</div>
    <h2>It never calls out a bad game</h2>
    <p>No worst player, no loss streaks, no LP lost.<br>Every card, badge and award is for something done well.</p>`, C.outro[0])

  const lastMs = C.outro[1]
  await D((h) => D.title(h), `
    <h2>How it’s built</h2>
    <div class="grid">
      <div><b>Bot</b></div><div>TypeScript, discord.js and Postgres with Prisma</div>
      <div><b>Rate limits</b></div><div>a hand-written sliding window for each region</div>
      <div><b>Scheduling</b></div><div>a hand-written min-heap, with no job queue</div>
      <div><b>Scoring</b></div><div>by role, against all ten players in the game</div>
      <div><b>Pictures</b></div><div>drawn by its Next.js site, and said in words when that is down</div>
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
