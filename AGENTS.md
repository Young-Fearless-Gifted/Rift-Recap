# ChatGPT / Codex project instructions

These instructions apply to the entire Rift Recap repository. Read them before
making changes. They carry the project guidance from `CLAUDE.md` into `AGENTS.md`
for ChatGPT / Codex.

When changing shared project guidance, update both `AGENTS.md` and `CLAUDE.md` so
the two assistants follow the same architecture, guardrails, and milestone status.
Treat the milestone notes below as recorded verification, not proof of the current
working tree; verify behavior relevant to your changes before claiming it works.

---

# Rift Recap

A Discord bot that watches a friend group's League games and hypes up how everyone played,
like an esports caster. One always-on TypeScript process + Postgres.

Full technical design: https://claude.ai/artifact/Pn2GbDG1uMo3ZpbEWJnonm

---

## Riot API policy guardrails — these are not style preferences

Every feature must satisfy all of these. Breaking one can get the API key revoked.

- **Post-game only.** Never surface live or in-game information, and never tell a player
  what to do in a running game.
- **Honor, never shame.** Every badge, alert and award is positive. No worst-player callout,
  no loss streaks, no LP-lost posts, no "most deaths" leaderboard. The MVP is named; nobody
  else's placement is framed as a ranking.
- **"Performance score", never a rating.** The 0–10 number scores *one game*. Never label it
  a player rating, skill rating, MMR or Elo, in code comments, embeds or variable names.
- **No betting or predictions**, even with fake/joke points.
- **Opt-in only.** Only players who ran `/link` are tracked. Enemy players are never named
  or displayed — their stats exist only inside `matches.raw` for lobby percentile math.
- **No Riot branding** or any implication that Riot endorses this bot.

---

## Commands

```bash
npm run dev               # run the bot with reload, loading .env
npm start                 # run the bot (prod: env comes from Railway, not .env)
npm run typecheck         # tsc --noEmit
npm test                  # vitest run
npm run test:watch        # vitest, watch mode
npm run db:generate       # regenerate the Prisma client after a schema change
npm run db:migrate        # create + apply a migration (dev)
npm run db:deploy         # apply migrations (prod)
npm run db:studio         # browse the database
npm run commands:register # push slash command definitions to Discord
npm run rescore           # recompute performance scores and refresh score-based records
npm run rescore -- --compare # compare stored and current scores without writing
npm run backup            # save the whole database to ~/Rift-Recap-Backups
npm run backup:restore -- <file> # put one into RESTORE_DATABASE_URL, which must be empty
npm run milestones:backfill # write earned milestones silently, after a ladder change
npm run moments:backfill  # hand out cards old games earned, silently, after a rule change
npm run stories:backfill  # read how stored games went from their timelines, silently
npm run friends:backfill  # add old games friends shared in other modes, silently
npm run preview           # one of everything from sample data: the pictures and the words
npm run preview:post      # the same, posted to the bot test server
npm run roles:baselines   # print ROLE_BASELINES from stored games, to paste into the scorer
npm run emoji:sync        # upload item/rune/spell/champion icons as app emoji (after a patch)
```

Environment lives in `.env`, loaded by Node's native `--env-file` (no `dotenv`
dependency). Copy `.env.example` to `.env` to start. Required keys: `RIOT_API_KEY`,
`DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `DATABASE_URL`; optional `LOG_LEVEL`,
`REPORT_STYLE`, `WEB_BASE_URL` (where `web/` is hosted; `/webpage` needs it) and
`DONNIE_DISCORD_ID` (who `/donnie` is about).
`src/env.ts` validates all of them at startup, so a missing key fails immediately.
Never commit `.env`.

---

## Stack decisions already made — don't substitute

| Concern | Choice | Note |
| --- | --- | --- |
| Runtime | TypeScript on Node 26 | ESM (`"type": "module"`) |
| Discord | discord.js v14 | v15 is not stable yet |
| Database | Postgres (Supabase free tier) | |
| ORM | Prisma 7 | generator is `prisma-client`, not `prisma-client-js` |
| DB driver | `@prisma/adapter-pg` + `pg` | Prisma 7 *requires* a driver adapter |
| Riot client | hand-written on native `fetch` | no axios, no SDK |
| Rate limiting | hand-written sliding window | **never** install a rate-limit package |
| Scheduling | hand-written min-heap | **never** install a job-queue package |
| Tests | Vitest | |
| Hosting | Railway | needs a long-lived process; Vercel can't host the bot |

The hand-written rate limiter and scheduler are the point of the project. Do not replace them
with a library, even a better one.

### Prisma 7 specifics

```prisma
generator client {
  provider = "prisma-client"
  output   = "../src/generated"
}
```

Import from the generated output path and pass an adapter — not from `@prisma/client`.
Relative imports carry a `.ts` extension in this project (see `tsconfig.json`):

```ts
import { PrismaClient } from './generated/client.ts'
import { PrismaPg } from '@prisma/adapter-pg'
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) })
```

Models are PascalCase, tables and columns snake_case via `@map` / `@@map`. Enums cover
vocabulary *we* define (badges, roles, record keys); anything Riot defines (champion, tier,
division, queue type) is stored as `String` so a new Riot value never breaks a write.

Pin `prisma` and `@prisma/client` to the same 7.x version. The `prisma` CLI's npm `latest`
tag points at an 8.0 release candidate; never install it unpinned.

---

## Build plan

**Current scope: League of Legends only.** Ranked solo (`420`), flex (`440`) and Ranked 5s
(`710`) are the stats. Any other mode friends play together is kept for the story. TFT is
deferred until League works end to end.
Its stubs (`src/matches/scoreTft.ts`, the TFT branches in highlights, the TFT queue id)
stay unimplemented — leave them alone rather than filling them in opportunistically.

Eleven milestones. Each ends in something runnable. Don't start the next until the current one
works end to end.

- [x] **M0 — Talk to Riot (League only).** ✅ Verified 2026-12-03 against a live personal key. Script turns a Riot ID into a PUUID, fetches the
      last 5 **League** match ids, and prints each game's result and KDA. No TFT calls.
      Register the key as a *personal* project the same day: the auto-generated development
      key expires every 24 hours. The script reads `RIOT_API_KEY` directly rather than going
      through `src/env.ts`, so it runs before a Discord app or database exists.
- [x] **M1 — Database + `/link`.** ✅ Verified 2026-12-03: 11 tables live on Supabase,
      bot online, `/link` and `/setchannel` write real rows. Direct connection (IPv6) is in
      use; if Railway turns out to be IPv4-only in M8, switch DATABASE_URL to the session
      pooler — no code change.
- [x] **M2 — Rate limiter + poller.** ✅ Verified 2026-12-03: limiter + heap under 17 tests,
      poller ingested 5 real matches, a second poll cost one request and stored nothing.
      `/live` forces an immediate check.
- [x] **M3 — Scoring, badges + `/rate`.** ✅ Verified 2026-12-03: 37 tests, all 5 stored
      games scored, `/rate` live in Discord. Remakes under 5 minutes are stored but not
      scored. **Weights validated 2026-12-03**: all 10 tracked performances were reviewed
      against the games as they actually felt and the scores matched — including a
      15-minute 2/0/7 support game at 8.4, which holds `HIGHEST_SCORE` and was confirmed
      correct. The weight table is pinned by a test, so changing it has to be deliberate.
      `npm run rescore` recomputes everything from `matches.raw`, so a re-tune costs one
      command and no Riot calls.
- [x] **M4 — Caster squad report.** ✅ Verified 2026-12-03: 56 tests, 2 real flex games
      detected as squad games, report posted into the server's report channel. Only games
      started within `POST_FRESHNESS_MS` (3 hours) auto-post, and an existing `squad_games`
      row means already reported — so a `rescore` never re-posts old games. Full Squad mode
      was first **witnessed live 2026-12-04**, once a second server with 5 linked
      players existed: `FULL SQUAD` title, its own caster lines, five badges.
      **Auto-post witnessed live 2026-12-04**: the poller found a fresh ranked solo game on
      its own and posted the report unprompted — a loss, reported entirely positively.
- [x] **M5 — Duo synergy.** ✅ Verified 2026-12-03: `/duo` and `/stack` registered and
      serving, with both embeds rendered from the 2 real squad games. Pairs come from every 2-combination inside a squad game, counting
      only players on the squad's own team. A pair needs 3 games together and at
      least an even record to be crowned. Pairs below even are counted but never listed — there is no worst duo.
      Full Squad got its first live data 2026-12-04: 5 full-squad games in the second
      server, enough to crown a Best Five.
- [x] **M6 — Highlights, records, milestones.** ✅ Verified 2026-12-03: 103 tests. Backfill
      from `matches.raw` set all 4 records, 7 milestones and both players' rank snapshots
      without one Riot call or one post. `/records` and `/profile` registered and serving. Rank comes from
      `league/v4/entries/by-puuid` (one `na1` call; Riot retired the summoner-id hop), and is
      refreshed only after a new ranked game is ingested, never on a poll tick.
      Promotions post; demotions write a snapshot and post nothing. No live pentakill or
      rank-up has been seen yet — both paths are unit-tested, not witnessed.
- [x] **M7 — Sessions + weekly awards.** ✅ Verified 2026-12-03: 130 tests. Backfill built
      2 sessions from the real squad games and closed both *silently* — a session whose last
      game is outside the 3-hour window never posts a recap, so importing old games cannot
      spam the channel. `/recap` registered and serving; the
      Sunday awards embed renders and correctly **omitted** Biggest Climb and Most Improved
      because neither had a positive candidate. Awards run on the poll tick, Sunday 18:00
      Pacific, `awards_posted_at` written before posting.
      **Session recap witnessed live 2026-12-04**, which exposed a real bug: session
      boundaries were measured from when a game *started*, so a 37-minute game was
      recapped 49 seconds after it ended and every session held exactly one game. Now
      measured from the end (`startedAt + durationS`). `SESSION_GAP_MS` is **90 minutes**,
      not the doc's 30: the window has to contain a whole next game, because a game is
      invisible until it ends — real games ran up to 39 minutes while the breaks between
      them were only 4-22. The cost is recap latency; the recap lands 90 minutes after the
      last game ends. Keep it below `POST_FRESHNESS_MS` or recaps stop posting entirely —
      a test pins that. Needed one additive column
      (`guilds.awards_posted_at`) — still 11 tables.
      `/squad`, `/leaderboard` and `/spotlight` were cut on 2026-12-22: the page and the
      Sunday awards already say what they said, and `/squad` listed losing records.
- [x] **M8 — Deploy.** ✅ Verified 2026-12-21: running 24/7 on Railway with the personal key.
      Repo is deploy-ready and the whole path was verified locally against a real
      production-only install (`npm install --omit=dev`): `prisma generate` runs without
      `typescript`, `db:deploy` applies migrations, `npm start` connects, and SIGTERM
      shuts down cleanly. **`tsx` and `prisma` are runtime dependencies, not dev ones** —
      native Node cannot run this code (it uses TypeScript parameter properties, which
      strip-only mode rejects), and the Prisma CLI runs on install and pre-deploy.
      Live as the service `Rift-Recap` in the Railway project `giving-patience`, reaching
      Supabase through the session pooler. Its clock is UTC. Pushing to GitHub does not
      redeploy it: the 2026-12-21 version was sent from the laptop with `railway up`.
      **Railway ignores `railway.json` for this service**, so its pre-deploy step never runs.
      Run `npm run db:deploy` by hand before deploying a schema change.
      **Catch-up witnessed live 2026-12-21**: the first poll after the update recovered 16
      scored games one player had lost, updated three records and posted nothing.
- [ ] **M9 — Show it off.** Next.js leaderboard page, README screenshots, demo video.
      The page is built in `web/` and was checked against real data on a read-only
      connection 2026-12-21. Live on Vercel the same day at
      <https://rift-recap-gray.vercel.app> (project `rift-recap`, deployed with the CLI from
      the repo root, not connected to GitHub). `DATABASE_URL` is set there and the
      `history_and_web_page` migration was applied to the live database on 2026-12-21. An
      open private page reads the database again every minute. `/webpage` ran in both servers
      the same day and both pages load. The README screenshot and the three demo videos were
      rebuilt on 2026-12-24 from `npm run preview`.
- [x] **M10 — Nights, pictures and goals.** ✅ Live 2026-12-24: 427 tests, the site, the bot and
      16 commands deployed, and one of every new card posted to the bot test server from live
      data. Every game friends play together counts in any mode, every night gets a recap, and
      reports, rank-ups and the weekly awards are pictures. New: `/road`, `/wrapped`, `/mayhem`,
      nine kinds of card, frames, skins, the weekly goal and the Crowd Favorite.
      **Not seen yet**: the bot posting any of it on its own. Nobody had played since.
      The one-time scripts ran and posted nothing. `friends:backfill` was stopped partway and
      undone, because it takes every mode and 116 of its first 135 games were normal drafts
      nobody had asked for. Only 47 Swiftplay and 7 ARAM games were added.
      The order for a release like this: `npm run backup`, `npm run db:deploy`, deploy `web/`,
      deploy the bot, `npm run commands:register`, then `stories:backfill`, `moments:backfill`
      and `rescore`. The site goes before the bot because the bot asks it for the new pictures.
      The scripts share the bot's Riot key, so a 429 can make one skip a game: run it again.
      A rescore of 194 games takes about ten minutes from the laptop.

Keep the checkboxes current — tick a milestone only when it runs, not when the code is typed.

---

## Layout

```
prisma/schema.prisma          the 13 tables (M1)
prisma.config.ts              Prisma 7 CLI config: schema path + DATABASE_URL
src/index.ts                  starts the Discord client + poller
src/env.ts                    zod-validated environment
src/logger.ts                 pino logger
src/db.ts                     Prisma client + pg adapter singleton
src/dbConnection.ts           pure: encrypted, verified connection settings for Supabase
src/backup.ts                 the whole database as one file, and the way back
src/generated/                generated Prisma client (gitignored build artifact)
src/riot/riot.ts              the shared RiotClient + RateLimiter singletons
src/riot/routing.ts           routing values and base URLs
src/riot/schemas.ts           zod schemas for Riot responses
src/riot/client.ts            typed fetch wrappers (account, match, tft-match, league)
src/riot/rateLimiter.ts       sliding windows, one pair per routing value
src/poller/minHeap.ts         hand-written heap + poll intervals
src/poller/scheduler.ts       poll loop, backoff, Sunday awards job
src/matches/ingest.ts         poll a player, dedup, store matches.raw
src/matches/recovery.ts       pure: how far back a poll reads, which games need work
src/matches/backfill.ts       catch a newly linked player up, posting nothing
src/matches/performances.ts   score a stored match, write performances rows
src/matches/processMatch.ts   add a game to the night, find the squad, post its report
src/matches/squad.ts          pure squad rules: which modes are kept, sizes, freshness
src/matches/squadReport.ts    what the report on one game says, for the post and its picture
src/matches/story.ts          pure: how a game went from one side, and the line worth saying
src/matches/scoreLeague.ts    role-weighted performance score and category breakdown
src/matches/scoringContext.ts post-game phase scores and champion reference quartiles
src/matches/scoreTft.ts       placement-based scoring
src/matches/badges.ts         MVP + badge assignment
src/features/awards.ts        weekly awards: who won what, for the post and its picture
src/features/awardRules.ts    pure: one award each, ladder points, the Sunday and New Year's gates
src/features/weeklyPosts.ts   post the weekly awards and the New Year's Eve wrap, count reactions
src/features/goal.ts          the weekly goal: wins with a friend on the team, in any mode
src/features/wrapped.ts       a year in review, for one player or the whole server
src/features/playerCard.ts    one player's card, collection and quests, for /profile and its picture
src/features/profileRules.ts  pure: champion pool, main role, what the page's card shows
src/features/season.ts        ranked totals and the game of the week, for the page and the awards
src/features/lastGame.ts      a player's latest game, for the /rate picture
src/features/lastGameRules.ts pure: the numbers in a game that beat the most of the lobby
src/features/roadRules.ts     pure: LP left to a rank, the stairs, wins and streaks
src/features/road.ts          what /road and /donnie show, for their picture and their words
src/features/rankUp.ts        what a rank-up picture shows
src/features/frameRules.ts    pure: the card frames, and the quest that unlocks each one
src/features/alerts.ts        what a game earned: written down first, announced after its report
src/features/alertRules.ts    pure rules: rank order, multikills, records, milestone ladders
src/features/highlights.ts    pentakill/quadrakill + rank-up alerts
src/features/records.ts       server hall of fame, write-before-announce
src/features/milestones.ts    one-time milestones, write-before-announce
src/features/momentRules.ts   pure: what earns a moment card, and what a quote may say
src/features/moments.ts       hand out and number moment cards, read each player's card style
src/features/rank.ts          rank snapshots + ranks reached for the first time this season
src/features/duo.ts           duo + Full Squad queries over squad_games
src/features/duoRules.ts      pure pair/lineup math: crowning, the no-worst-duo cut
src/sessions/sessions.ts      session grouping, typed-in games, posting recaps, stale-recap guard
src/sessions/recap.ts         what one night's recap says, for the post, /recap and its picture
src/sessions/sessionRules.ts  pure: the session gap, Carry of the Night, who stacked with whom
src/discord/client.ts         the Discord client (Guilds intent only)
src/discord/health.ts         event-loop lag, gateway drops, interaction age
src/discord/permissions.ts    pure: what posting needs + the matching invite
src/discord/commands/         one file per slash command, registered in index.ts
src/discord/embeds.ts         reports, alerts, recaps (renderer one: embeds)
src/discord/render/tokens.ts  pure: colour, formatting, queue names, champion keys
src/discord/render/champions.ts Data Dragon version + portrait URLs
src/discord/render/gameData.ts Data Dragon item, rune, spell and champion names + icons
src/discord/render/build.ts   a player's build as /rate text: emoji icons, or names
src/discord/render/championEmoji.ts champions as small inline icons beside a portrait
src/discord/emoji.ts          the app's own emoji, read over REST
src/discord/render/container.ts renderer two: Components V2
src/discord/render/index.ts   picks a renderer from REPORT_STYLE, falls back to embeds
src/discord/poster.ts         send an embed to a guild's report channel
src/discord/render/cardEditor.ts the /card menu and the card drop
src/discord/render/pictures.ts every post and reply that is a picture: address, alt text, what goes under it
src/discord/render/skins.ts   a champion's skins, from Data Dragon
src/discord/render/pictureMemory.ts pictures already drawn, so paging back is quick
src/discord/boardLink.ts      link a message to the web page, when the page is on
src/discord/render/boardLinks.ts pure: the small line, the button, labels, the component check
scripts/registerCommands.ts   push command definitions to Discord
scripts/rescore.ts            recompute scores after a formula change
scripts/backup.ts             save or restore a backup, keep the newest 30
scripts/syncEmoji.ts          upload build icons as app emoji, prune stale ones
scripts/backfillMilestones.ts write earned milestone rows silently, after a ladder change
scripts/backfillMoments.ts    hand out cards for every stored game, posting nothing
scripts/backfillStories.ts    fetch the timeline of games stored before the bot kept their story
scripts/backfillFriends.ts    add shared games in other modes from before the bot kept them
scripts/roleBaselines.ts      print ROLE_BASELINES from every stored game
scripts/testPost.ts           post one stored game's report, to check the Discord path
scripts/preview.ts            write every message as JSON from sample data, no database
web/                          the Next.js page: its own package, deployed on its own
web/lib/board.ts              one server's page, from the same queries as the commands
web/lib/caster.ts             what the jester says: facts off the page, one at a time
web/components/board-view.tsx the page's sections; their ids are the bot's link targets
web/components/binder.tsx     every moment card earned, and gaps for the ones nobody has
web/lib/pictures.ts           which picture answers which address
web/lib/picture-parts.tsx     the card, fonts and colours every picture is made of
web/lib/card-image.tsx        draws a moment card and the /profile picture
web/lib/road-image.tsx        draws /road, /donnie and a rank-up
web/lib/post-images.tsx       draws the report, the night's recap and the weekly awards
web/lib/command-images.tsx    draws /rate, /duo, /stack, /records and /wrapped
web/lib/sampleViews.ts        made up: one of everything the bot can say, for the previews
web/scripts/pictures.tsx      draws every picture from those into preview/
web/app/opengraph-image.tsx   what a link to the site unfolds into: sample data, on every page
web/app/card/[id]/route.ts    serves one moment card
web/app/s/[token]/[picture]/  serves every other picture, to the bot only
web/public/jester.png         the bot's avatar, cut out
web/app/s/[token]/page.tsx    a server's private page
web/app/page.tsx              public front page, sample data only
docs/riot-production-key.md   what Riot needs before the bot can go public
docs/demo/pipeline/           rebuilds the README screenshot and the demo videos
tests/                        limiter, heap, scoring, badges, embeds, pictures, posting,
                              squad + duo + alert + session + award + road + story rules
tests/fakeClock.ts            controllable clock for limiter tests (not a test file)
tests/factories.ts            participant, match, report and night builders
```

Stubs throw `Error('... not implemented — M<n>')` with the milestone that fills them in,
so `npm run typecheck` and `npm test` pass as the project fills out.

---

## Rules that keep the bot cheap and correct

- **Discord testing uses the bot test server (`1578277111326707824`).** Run slash commands
  and post embeds there. Treat **donnie want alpha fc** (`396884382880628736`) as read-only.
  You may query its rows, check its permissions, and inspect its data. A post or slash
  command there requires an explicit user request for that specific action in that server.
- **Every per-server aggregate filters by `guild_members`, not just by match.** A
  `performances` row exists for anyone linked in *any* server, so a query scoped only
  by match id leaks players who never ran `/link` here. `/duo` and `/stack` did exactly
  that until 2026-12-04, and it was invisible while one server held everybody.
- **The app is user-installable, so a command can run in a server the bot is not in.**
  `interaction.guild` is null there. `/setchannel` checks that, and checks the bot can
  actually post in the channel, before writing the row — a channel it cannot reach
  would leave the database looking configured and the channel silent for good.
- **"Recently played" is measured from when a game ENDED**, like session boundaries. A
  game is invisible until it finishes, so a start-based window drops a player to the
  slow cadence while they are most likely to queue again.
- **Only `/link` and the poller may call Riot.** Every slash command reads Postgres, so
  commands answer instantly. If a new command needs a Riot call, that's a design smell.
- **Dedup before fetching.** Check `matches` for the match ID first, so a 5-stack game
  normally costs one match request and one timeline request.
- **A game's story is kept with it.** The same timeline request gives `matches.raw` a
  `riftRecapStory` of 4 to 5 kB: gold each minute, every kill, what was taken. `sideStory`
  turns it into the one line the jester says. It never says a side that lost had been ahead,
  because everyone reads that as having thrown it away, and only a win gets the gold graph.
- **Scoring uses completed games.** One Match-V5 timeline request per newly ingested
  game supplies gold and XP pace at five-minute checkpoints. The compact phase
  scores and champion references are stored in `matches.raw.riftRecapScoring`; a
  missing timeline, incomplete phase, or older stored game uses the available summary
  stats. Reference samples use prior games in the same ranked queue, champion and role
  over 90 days, with a minimum of 24 performances from at least three linked players.
  They are stored with the scored match so a rescore has the same context. `/rate`
  reads only Postgres and explains the stored score when the inputs reproduce it.
- **Rate limits are per routing value.** Keep a separate window pair for each (`americas`
  for account/match, `na1` for league). A personal key allows 20 req/s and 100 req/2min.
  On a 429, read `Retry-After` and pause only that routing value.
- **Score against all 10 players in the lobby**, never against the squad only. That's what
  keeps scores fair as friends rotate in and out.
- **A raw lobby percentile scores the role, not the game.** Supports sit near 0.94 on
  vision and 0.06 on CS whatever they do; bot laners near 0.78 on CS and gold. Scoring
  those directly gave supports 6.28 and top laners 4.87 on average — a point and a half
  nobody earned. `ROLE_BASELINES` in `scoreLeague.ts` records where each role's
  percentiles actually sit, as quartiles, and `againstRole` bends a percentile through
  them so a support is measured against supports. Role spread is now 0.13. Never compare
  a stat across roles without going through it.
- **Baselines are quartiles, and that is not fussiness.** Centring on the mean moved top
  laners not at all (their distributions are skewed); centring on the median still left
  supports half a point clear (their distributions are squeezed against the ceiling).
  Three knots handle both. Regenerate with `npm run roles:baselines` when there is
  markedly more data, paste the table in, then `npm run rescore`.
- **UTILITY is Riot's word, Support is ours.** The database and `Role` keep Riot's
  vocabulary, so a wire value never needs translating on the way in. Everything rendered
  to a person goes through `roleLabel()` in `render/tokens.ts`, which also shortens
  MIDDLE to Mid and BOTTOM to Bot.
- **Ranked 5s is queue `710`, `RANKED_PREMADE_5x5`, and Riot does not publish it.** It is
  absent from `queues.json` (which does list `700` SR Clash and `720` ARAM Clash), so the id
  comes from live `match-v5` and `league-v4` responses. It is a third LP ladder, separate from
  solo and flex, and `RANKED_QUEUES` in `src/features/rank.ts` must list it or
  rank-up alerts and Biggest Climb silently ignore it. Because the queue is premade-only, a
  five-stack there is the entry requirement rather than an achievement, so its report is
  titled `THE FIVE` instead of `FIVE-STACK`.
- **Every other mode is for the story, ranked games are for the stats.** ARAM, Arena,
  Swiftplay, a normal draft or whatever Riot adds next month is kept only when two linked
  members of one server were on the same team (`isFriendsQueue`). It gets a report, a place in
  the night and a line in the page's latest games. Every stat query carries `RANKED_GAME`
  (`src/matches/squad.ts`), so no record, milestone, MVP count, duo or award comes from
  one, and a new stat query needs it too. The weekly goal is the one thing that counts them all.
- **Off the Rift there is no farm, vision or lane.** `isRiftQueue` says whether a mode has
  them. Without it nobody is praised for a number the mode does not have, and the only card
  is a pentakill. Arena puts everyone on side 100 or 200, so `sideOf` goes by the small team.
- **ARAM: Mayhem is typed in, because Riot hides it.** Queue `2400` is missing from every match
  list and asking for one of its games is a 403. `/mayhem` takes the wins, the losses and who
  was there, for the night's recap only. `typed_games` never feeds a stat or the weekly goal.
- **A streak is not read while games are still coming in.** With a loss missing, the wins on
  either side of it join up: linking once set a streak of seven that was really six.
  `catchingUp` skips it until the last game is in, and `rescore` works it out afresh.
- **A poll asks for every game, in every mode.** Riot's list does not say which mode a game was,
  so one that is not in the database is fetched to find out. A game nobody shared is dropped,
  remembered until the next restart so it is fetched once, and logged at `debug`. Asking queue by
  queue is what hid nineteen Ranked 5s games until 2026-12-04.
- **Never run two bot processes.** Both hold a gateway session, Discord delivers every
  interaction to both, and whichever loses the `deferReply` race logs `10062 Unknown
  interaction` while the user sees the command work fine. A tiny `ageMs` in that error means a
  duplicate instance, not a slow handler. It also doubles Riot polling and races the squad
  report's dedup check. After a restart, confirm with `pgrep -fl "tsx watch .*src/index.ts"`.
- **Store `matches.raw` always.** Re-scoring old games after a formula tweak must stay a
  one-script job.
- **A milestone alert names the player beside the label**, for example “bibi · Won on 5
  champions.” The next one waiting is a quest, worded as something to do: “Win on 10
  champions.”
- **A milestone is a rung on a ladder, never one-per-subject.** The first design gave a
  milestone for the first win on each champion; after one week of real play a profile
  carried 22 of them and climbing, which is not a milestone, it is a changelog.
  `MILESTONE_LADDERS` in `alertRules.ts` fixes what a player can hold (games, MVPs,
  champions won on), `milestonesReached` returns only the **highest** rung crossed so a
  backfill cannot announce five rungs at once, and `nextRungs` gives `/profile` one quest
  per family. `FIRST_WIN_ON_CHAMPION` stays in the enum with its rows intact — they
  are what the channel announced at the time — and is simply never rendered.
- **Widening a ladder means running `npm run milestones:backfill` in the same change.**
  Every tracked player is instantly owed the rows they already earned, and without the
  backfill the next game each of them plays announces the lot. The script writes the rows
  and posts nothing, which is the whole point: a written milestone never fires again.
- **The no-worst cut applies to lineups too, not just pairs.** `listedDuos` keeps pairs
  at or above an even record because "the bottom of a sorted list reads as a callout";
  `bestFive` was missing that filter and crowned a **3W 4L** lineup "Best Five" in a live
  channel — five people named and their worst number called their best. A lineup below
  even is shown as **Most-Played Lineup**, uncrowned. Any new "best X" picker
  needs the same cut.
- **Post-match copy reports the play or result directly.** Use a concrete fact when
  there is one to add. The card can carry the result and stats on its own.
- **`/stack` is lineup-first and browsable across five-player variants.** The card leads
  with the featured five’s own games together, W/L, and hours, followed by their Best Game
  Together (or Latest Game With This Lineup when they have no wins), real team objectives
  counted once from that match’s `matches.raw` team block, and that lineup’s Stack
  Milestones (`games`, `wins`, `streak` ladders plus next milestone). Server-wide totals
  sit in the `All five-stack games` footer. When a server has multiple five-player lineups,
  stateless Previous/Next buttons (`render/stackPager.ts`) browse every variant (crowned
  Best Five first, then by games played, never by worst record). The picture is the featured
  game's five as a hand of cards, Top to Support, and the words version gives each a section
  with a thumbnail. `editReplyOptions` sends `attachments: []`, so paging takes the last
  five's picture off before the next one goes on.
- **The hall of fame holds ten records, of two kinds.** Seven are the best single game
  anyone has had (score, kills, assists, damage, vision, CS/min, objectives); three are
  career totals that only climb (`MOST_GAMES`, `MOST_MVPS`, `LONGEST_WIN_STREAK`).
  `/records` lists career first. Adding a key means a migration, because `RecordKey` is a
  Postgres enum — and it must be a best. There is no key for deaths, losses or a longest
  losing run, and adding one would break the honour-never-shame rule the bot is built on.
- **A night is every game anybody played, alone or together.** Counting only shared games, 11 of
  the first 18 days had no recap at all. `stacksOf` works out who was on a team with whom, and
  one player's night has a layout of its own. A recap needs two games, and a night somebody lost
  all of on their own gets none (`worthARecap`).
- **`/link` catches a player up on everything it can, silently.** `backfillPlayer` reads
  their last 20 ranked games from Riot, takes one rank snapshot, then replays this
  server's records and milestones over their whole stored history — including games
  already stored because they linked in another server. Nothing posts: those games are
  days old, and writing a record or milestone row is exactly what stops it ever firing.
  That is the pattern for any backfill here — write the rows, skip the announcement.
- **A poll reads everything since the last complete one.** `players.history_checked_at` is
  how far a player's history has been read. Each poll pages forward from there with a day
  of overlap, so time offline is caught up on however long it was. The old fixed window of
  five games had lost 16 of one player's 50. The point moves only after a poll in which
  nothing failed; a 404 does not hold it, because Riot no longer has that game. Recovered
  games are written and never posted. Stored is not the same as done: a game stored through
  a friend still needs a row for a player who linked later, and that costs no request.
- **Unlinked means not polled.** `/unlink` keeps the player row for their history, so the
  scheduler reads `guild_members`, not `players`, to decide who to track.
- **Running totals are announced in steps.** Games post every 10, MVPs and win streaks
  every 5 or when someone new takes the record (`RECORD_STEPS`, `announcesRecord`). The
  row is written every time, so `/records` stays exact. Before this, 17 of 20 record cards
  over two weeks were one player's game count going up by one.
- **The web page is private to a server.** Riot allows a personal key for a small private
  group and not for public use, so a real board is reachable only through its random link,
  is never indexed, and is off by default. Turning it on with `/webpage` also links to
  it from the bot's messages in that server. The public front page uses
  made-up data. `DISCORD_INVITE_URL` stays unset until Riot approves a production key.
  `web/` gets `DATABASE_URL` and nothing else: never the Discord token or the Riot key.
- **The bot and the page link to each other, so their names must match.** Every command
  ends with one small link line (`withBoardLink`, or `withBoardLine` for plain text), and
  what the bot posts on its own carries a button (`withBoardButton`). They open the page at
  a `BoardSection` or a `playerAnchor`, both in `render/tokens.ts`, and the page uses the
  same values as element ids. The page links back to the reports the bot
  posted and names the slash command behind each section. A lost link never loses a message.
- **The page is the avatar, blown up.** Black and crimson hood, white face, cyan eyes, and
  MS Paint's own palette for everything else. It has one look on purpose, not a light and a
  dark one. A card shows no zeros, an unheld record says so, and no player is compared with
  another: the thing to beat is always a number.
- **Every table has row level security on, with no policies.** Supabase can serve the
  `public` schema over a web API to anyone with the project's public key, and nothing here
  uses it. The owner role the bot, page and Prisma use is exempt. A new table needs its own
  `ENABLE ROW LEVEL SECURITY` in the migration that adds it; a test checks.
- **Connect through `connectionTo()`.** The driver connects unencrypted unless told
  otherwise, and did until 2026-12-22. It pins Supabase's root certificate, which expires on
  2031-04-26. An `sslmode` in `DATABASE_URL` is ignored for a Supabase host.
- **`/road` is anyone's climb to the next rank, and it only looks up.** It shows LP left and
  the stairs, then wins, their best champion, their longest streak, their best game and their
  last five, from Solo/Duo only. A drop in LP gets no line, and a number that is not going
  their way is left out (`roadStats`). The goal is the tier above their best this season, or
  one they pick, and a goal once reached stays reached.
- **`/donnie` is the same road with his own words on it.** It is always to Gold, up Silver's
  stairs. His quotes are kept exactly as he spelled them. Who he is lives in
  `DONNIE_DISCORD_ID`, never in this public repo, and he has to be linked in the server like
  anyone else.
- **A rank-up is a rank nobody had seen them at this season.** Climbing back to one is not
  posted: everyone saw the first post, so a second one only says they dropped. Half of the first
  six were that. "Up from" is the best they had been, and Riot's count of season games, kept on
  each snapshot, is how a new season is told from a bad month (`isNewPeak`).
- **A formula change is not finished until `npm run rescore` has run.** The 2026-12-10
  change went out without it, so for two weeks 90 of 153 saved scores, the top-score record
  among them, came from a formula nobody could still score with. Take a backup first.
- **Backups are ours to take.** Supabase's free plan keeps none, and ranks, records and
  report links cannot be read from Riot again. A new table goes in `BACKUP_TABLES`, after
  the tables it points at; a test checks. The files hold private page links and Discord
  ids, so they never go in this public repo.
- **The awards clock is the players', not the host's.** Railway and Vercel run on UTC,
  where 18:00 is breakfast for this group. `AWARDS_TIME_ZONE` sets whose evening it is, for
  the bot and the page's countdown alike.
- **A game earns at most one moment card, named after the best thing in it.**
  `MOMENT_KEYS` is the order of preference, rarest first. The row is written before the drop
  posts, its number is never reused, and a card for a multikill or a record replaces that
  alert. A card can come from a loss or a normal game, and nothing on it says it was a loss.
  There are no packs, trades or luck: playing is the only way to get one.
- **A comeback card belongs to the team.** Everyone on it gets one, so the report says so once
  and no card is dropped for each of them.
- **Gold stays rare.** A card is printed in gold for a pentakill, or for a record that still
  stands. When a record is beaten, the old card goes back to white by itself.
- **A frame is a finished quest.** Each one in `FRAMES` belongs to a rung of a milestone ladder
  and is checked when it is shown, like a title. A skin is only a choice of art.
- **A finished quest stays finished.** The count behind it can drop, because someone who links
  later can take the MVP of an old game. `nextRungs` starts from the milestones on record, so
  nobody is sent after a rung they hold, which would announce nothing when they got there.
- **Nobody takes home two awards.** Six used to go to two people out of eight. `oneEach` gives
  each person the first thing they led the week in, and what they also led is left out rather
  than handed to a runner-up, because an award has to be true. Everyone else who played is
  named under it.
- **A reaction is a vote.** The bot starts each picture off with 🔥. When the awards go out it
  counts who reacted to the week's cards and reports, for the Crowd Favorite. It reads its own
  posts by their ids and never the channel, and keeps the count, not the names.
- **The site draws the card, so Discord and the binder show the same one.** The bot fetches
  the picture first and posts the card in words when it cannot. `/card/<id>` uses the
  moment's random id, never the page's private link, and goes dark when the page is off.
- **`/profile` is the card, a collection and quests, not a stat page.** The owner cut the
  long version on 2026-12-22: records and best game are on the back of the card on the page,
  and match history is on OP.GG. With the page off or down, the same card is said in words.
- **A picture's address is a secret.** `pictureUrl` puts the page's private link in it, so the
  bot downloads the picture and sends a file, and the address never goes in a message. Every
  picture goes through `withPicture`, which takes the words version too and uses it whenever
  there is no picture, or the bot may not attach files. A new one needs an entry in
  `PictureKind`, `web/lib/pictures.ts`, `render/pictures.ts` and both preview scripts. Drawing takes the site 2 to 6 seconds, so `/stack` has the lineups on
  either side drawn before anyone presses for them and keeps them in `PictureMemory`. The key
  is everything the picture shows (`shows`), so a new game can never bring back an old one.
- **Nothing in large type is a low number.** `proudRecord` gives "11–9", or "3 wins" when there
  are fewer of them than losses, and `proudScore` gives nothing under 5. A report has no scores
  and no order of merit: Top to Support, each with what they did best (`standoutNumbers`). It
  used to list all five by score, which put a 3.9 beside someone who had stolen two dragons.
  Everyone's numbers are in the fold-out under it, for whoever wants them.
  `/stack` and `/duo` put a KDA under each name, always from their best game together.
- **A card style is checked when it is shown, not only when it is chosen.** A title has to
  be earned by the account linked now. A quote is up to 60 characters with no links or
  pings, and a server manager can remove one with `/card remove_quote_of`.
- **Changing what earns a card means running `npm run moments:backfill` first.** It goes
  oldest first and knows which old game holds a record. A rescore does neither. A card already
  held is only ever renamed to History or Pentakill, because someone may be wearing its name.
- **Never delete `.vercelignore`.** Vercel's uploader ignores `.gitignore` and does not skip
  `.env`, so without that allowlist a deploy sends every secret in the repo. Run
  `vercel deploy --dry` first after changing it.
- **Milestones, records, recaps, awards and the year in review fire once.** Write the row —
  `milestones`, `records`, `sessions.recap_posted_at`, `guilds.awards_posted_at`,
  `guilds.wrapped_year` — *before* announcing. A crash then costs one post instead of
  duplicating it in a channel other people read.
- **What a game earned is written before its report, and posted after it.** `recordEarned`,
  then `processMatch`, then `announce`: the report shows the cards, so they have to be there.
- **A squad report remembers where it was posted.** `squad_games.report_channel_id` and
  `report_message_id` are written once the report is sent, and `moments` keeps the same for a card. The session recap links back
  to each game's report, and every alert a game earns (multikill, rank-up, record,
  milestone) replies to that report when it is in the same channel. Reports posted before
  2026-12-10 have no ids, so their recaps carry no links. That is expected, not a bug.
- **Anything auto-posted needs a freshness guard.** Squad reports, highlight alerts and
  session recaps all check the 3-hour window, so a `rescore` or a backfill leaves the
  database correct and the channel silent. A new auto-post without this guard will dump
  history into Discord the first time it runs.
- **Nothing at startup may depend on a devDependency.** A production install has none,
  and a missing one is a crash loop, not a warning. `src/logger.ts` picks its pretty
  transport by resolving `pino-pretty` rather than by reading NODE_ENV, because Railway
  does not set NODE_ENV and the bot died on boot when it was trusted to.
- **After a schema change, run `npm run db:generate`.** `db:migrate` applies the migration
  but leaves the generated client stale, and the failure is a `PrismaClientValidationError`
  at runtime that typecheck does not catch.
- **A surface is drawn by one of two renderers, chosen by `REPORT_STYLE`.** `embed` is
  the fallback and needs no network; `container` (the default) is Components V2, the only
  layout that puts a champion portrait beside each player. **A card drop, `/profile`, `/road`,
  `/donnie`, `/rate`, `/duo`, `/stack`, `/records`, `/wrapped`, the night's recap, the squad
  report, a rank-up and the weekly awards are pictures**, by the owner's decisions on 2026-12-22
  and 2026-12-24. The site draws them, and everything else stays components. A satori PNG
  renderer existed and was removed on 2026-12-10 at the owner's request: the bot itself draws
  nothing, so do not bring back satori or a canvas, and do not turn another reply into a
  picture without asking. A V2 message may carry no `content` and no `embeds`, which is why `poster.ts`
  takes a `Post` rather than an embed. Every renderer reads the same view model, so a
  change of surface never changes what a report says, and every path falls back to an
  embed — a render that throws would otherwise lose the post for good.
- **The other alerts are containers, with an accent per kind.** Pentakill red, record purple,
  milestone blue, so the channel says what happened before a word is read. A pentakill carries
  the champion's portrait, because that alert is about one champion. `alerts.ts` builds
  `HighlightView`s and renders them; it no longer builds embeds directly.
- **Every slash command replies with a container, whatever `REPORT_STYLE` says.** That
  variable picks the surface for the three things the bot posts *on its own* — squad
  report, session recap, weekly awards. A command reply is something a person asked for
  and is looking at, so it always takes the richest surface; only `REPORT_STYLE=embed`
  turns them all back, as the escape hatch. Replies go through `replyOptions()` in
  `poster.ts`, because the V2 flag has to travel with the message and `editReply` and
  `channel.send` take the same payload through different option types. A command that
  renders a container must `deferReply()` first when its container awaits a Data Dragon
  version — `/rate` used to answer with `reply()` and had to change.
- **A container may hold 40 components, nested ones counted.** What is inside a fold-out
  counts too (`CollapsibleBuilder`, component type 24, added to Discord in December 2026). A card whose rows
  each get a section pays section + text + thumbnail per row, and going over does not
  degrade the card — Discord rejects the whole message and the command answers
  `Invalid Form Body`. The old `/squad` cost 6 a player on a base of 5 and broke silently the
  day a sixth person linked. A card that grows with the roster builds its portrait version,
  counts it with `countComponents`, and falls back to one text block for everyone if it
  does not fit, as `sessionRecapContainer` does: never drop a member to make room, drop the pictures. Rows joined into a
  single `text()` with newlines cost one component however many there are, which is why
  `/records` and `/duo` never hit this. `tests/componentBudget.test.ts`
  pins every growing card against the limit.
- **Two surfaces must never open with the same heading.** `/rate` and `/profile` both
  led with `## name#tag` and were indistinguishable in a channel, so `/rate` says
  `Last Game — name#tag`. The check is cheap: `npm run preview` writes every container
  to `preview/*.json`, so the headings can be read side by side.
- **Data Dragon is not the Riot API.** It is a static CDN with no key and no rate limit, so
  "only `/link` and the poller may call Riot" does not cover champion portraits. Nothing is
  fetched at all — the URL goes in the message and Discord loads it.
- **A build is drawn with the app's own emoji.** `/rate` shows keystone, secondary tree,
  summoner spells and items from `matches.raw` (no Riot call). Each icon is an application
  emoji named after the piece plus a kind and id (`InfinityEdge_i3031`), uploaded by
  `npm run emoji:sync`, so hovering it in Discord says what it is. Champions are emoji
  too (`Graves_c104`), beside each game when `/donnie` is said in words. Run the
  sync after a patch adds champions or items; it only touches emoji with an
  `_i`/`_r`/`_s`/`_c` suffix. A
  row is all icons or all names, never a mix, and a missing icon or an unreachable Data
  Dragon falls back to names rather than losing the card.
- **`npm run preview` renders every surface from sample data**, with no database and no Riot
  key: the pictures as PNGs, and every message as JSON. A new surface is added to
  `web/lib/sampleViews.ts` and both scripts in the same change that adds it. It is how a
  pentakill or a year in review gets looked at before one ever fires, and where the README
  screenshot and the demo videos come from. `preview:post` goes to the bot test server only.
- Validate every Riot response and every env var with zod at the boundary. TypeScript types
  alone don't catch a shape change in Riot's JSON.
