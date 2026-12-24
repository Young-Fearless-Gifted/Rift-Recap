# Rift Recap

A Discord bot that watches a friend group's League of Legends games and talks about how
everyone played, like an esports caster. It finds finished games on its own, posts a report on
the ones friends played together, recaps the night, and keeps records, cards and weekly awards.

**[Project page and demo](https://jacens.dev/riftrecap/)** ·
**[Live site (sample data)](https://rift-recap-gray.vercel.app)** ·
**[One-minute video](docs/demo/rift-recap-demo-60s.mp4)**

<img src="docs/demo/squad-report.png" alt="A report in Discord: the word WIN, five player cards with what each one did best, and a graph of the gold lead" width="520">

It has been running on Railway since December 2026 for a small private group of friends.

**Built with** TypeScript on Node, [discord.js](https://discord.js.org/) v14, Postgres with
[Prisma](https://www.prisma.io/) 7, Next.js, Zod and [Vitest](https://vitest.dev/).

## How it works

```mermaid
flowchart LR
  Riot[Riot Games API] --> Limiter[Rate limiter]
  Limiter --> Poller[Poller]
  Poller --> Scoring[Scoring and badges]
  Scoring --> DB[(Postgres)]
  DB --> Posts[Reports, recaps and awards]
  DB --> Commands[Slash commands]
  DB --> Web[Next.js site]
  Web -->|pictures| Posts
  Web -->|pictures| Commands
  Posts --> Discord[Discord]
  Commands --> Discord
```

Slash commands read only Postgres, so they never wait on Riot. The exception is `/link`,
which looks up the player and loads their recent games.

## What it does

It posts these on its own, in the channel `/setchannel` picked:

- **A report** on every game two or more friends played together, in any mode Riot shares.
- **A moment card** for something special in a game, like a steal, a comeback or a pentakill.
- **Rank-ups, records and milestones.** A finished milestone unlocks a frame for your card.
- **A recap of the night**, 90 minutes after the last game, with how each stack did.
- **Weekly awards** on Sunday evening, and a year in review on New Year's Eve.

| Command | What it shows |
| --- | --- |
| `/link`, `/unlink` | Opt in with a Riot ID, or out again |
| `/rate` | How your last game went |
| `/profile` | Your card, your collection and your quests |
| `/card` | Change your card: title, frame, champion, skin and quote |
| `/road` | How far you are from the next rank |
| `/duo`, `/stack` | How pairs and fives do together |
| `/records` | The numbers to beat |
| `/recap` | The last night again |
| `/mayhem` | Add ARAM: Mayhem games to tonight's recap, because Riot keeps them hidden |
| `/wrapped` | Your year, or the whole server's |
| `/live` | Check for finished games now |
| `/setchannel`, `/webpage` | For whoever manages the server |

## The interesting problems

- **Staying inside Riot's rate limits.** A personal key allows 20 requests a second and 100
  every two minutes, counted separately per region. A
  [sliding-window limiter](src/riot/rateLimiter.ts) queues callers so two can never take the
  same slot, and a 429 pauses only the region that sent it.
- **Deciding who to check next.** A [min-heap](src/poller/minHeap.ts) orders players by when
  they are due. Someone who just finished a game is checked every 2 minutes, everyone else
  every 5.
- **Not losing games during an outage.** Each player carries the point their history has been
  read up to, and it moves only after a poll where nothing failed. The next poll
  [reads the whole gap](src/matches/recovery.ts), and old games are saved without being posted.
- **Not posting twice.** Records, milestones and recaps are written to the database before
  they are announced. A crash can cost one post, but never repeats one.
- **Scoring roles fairly.** Supports always lead on vision and trail on farm. The
  [performance score](src/matches/scoreLeague.ts) compares a player with their whole lobby,
  then adjusts for what is normal in their role.
- **Finding the story in a game.** Riot's timeline says when everyone died and how much gold they
  had. [A few rules](src/matches/story.ts) turn that into one line worth saying, such as winning
  from 15 kills down. A lost game gets the best true thing about it, or nothing.

The rules are kept in pure functions, and the limiter takes a fake clock, so more than
400 tests run in about a second with no database or network.

---

## Getting started

### 1. Prerequisites

- **Node 24 or newer** (developed on 26) — `node -v`
- **A Riot API key.** Register a *personal* project on the
  [Riot Developer Portal](https://developer.riotgames.com/). The auto-generated development
  key expires every 24 hours; a personal-project key does not. Each person needs their own.
- **A Discord application** with a bot token and client id, from the
  [Discord Developer Portal](https://discord.com/developers/applications), invited to your
  server with the `bot` and `applications.commands` scopes.
- **A Postgres database.** The Supabase free tier is what this is built against.

### 2. Install

```bash
git clone https://github.com/Young-Fearless-Gifted/Rift-Recap.git
```

```bash
cd Rift-Recap && npm install
```

`npm install` also runs `prisma generate`, which creates the typed database client in
`src/generated/`. That folder is a build artifact and is not committed, so it has to be
generated locally — the `postinstall` script handles it for you.

### 3. Configure

```bash
cp .env.example .env
```

Then fill in:

| Variable | Where it comes from |
| --- | --- |
| `RIOT_API_KEY` | Riot Developer Portal — your own personal-project key |
| `DISCORD_TOKEN` | Discord Developer Portal → your app → Bot → Reset Token |
| `DISCORD_CLIENT_ID` | Discord Developer Portal → your app → General Information |
| `DATABASE_URL` | Supabase → Project Settings → Database → connection string |
| `LOG_LEVEL` | Optional. `info` by default |

Everything is validated at startup, so a missing or empty key fails immediately with a
message naming it rather than halfway through the first Riot call.

`.env` is gitignored and must never be committed.

Connections to Supabase are always encrypted and checked against its certificate, so
`DATABASE_URL` needs no SSL settings.

### 4. Set up the database

```bash
npm run db:deploy
```

Skip this if you are pointing `DATABASE_URL` at a database someone has already migrated.

### 5. Register the slash commands and run

```bash
npm run commands:register
```

```bash
npm run dev
```

---

## Deploying to Railway

The bot is one always-on process, so it runs as a Railway service with no public
domain and no port. Railway no longer reads `railway.json` for this service, so its
settings live in the dashboard.

1. **New Project → Deploy from GitHub repo**, and pick this repository.
2. **Variables** — add these four. Railway injects them into the process; `.env`
   is gitignored and never leaves your machine.

   | Variable | Where it comes from |
   | --- | --- |
   | `RIOT_API_KEY` | Riot Developer Portal, your personal project |
   | `DISCORD_TOKEN` | Discord Developer Portal → Bot |
   | `DISCORD_CLIENT_ID` | Discord Developer Portal → General Information |
   | `DATABASE_URL` | Supabase → Connect → Session pooler |

   `LOG_LEVEL` is optional and defaults to `info`. `DONNIE_DISCORD_ID` is optional: the
   Discord user `/donnie` follows. `WEB_BASE_URL` is optional too; see
   [The web page](#the-web-page).
3. **Deploy.** Railway runs `npm ci`, which triggers `prisma generate` through
   `postinstall`, then `npm start`.

Pushing to GitHub does not update the bot. To send it new code, run `railway link` once to
pick the project, then:

```bash
npm run db:deploy
npx @railway/cli up
```

The first line matters only after a schema change, and nothing on Railway does it for you.

That is the whole deployment. A few things worth knowing:

- **Slash commands do not need registering from Railway.** `npm run commands:register`
  talks to Discord's REST API, so running it once from your laptop registers the
  commands for the application wherever the bot happens to be running. Re-run it
  only when a command's name, description or options change.
- **Use Supabase's Session pooler on Railway.** The direct connection is IPv6-only, and
  this service has IPv6 switched off.
- **Run the bot in one place at a time.** Two instances on the same token both poll
  and both post, so you get doubled reports. Stop the local `npm run dev` once
  Railway is live.
- **An outage does not lose games.** Each poll reads everything since the last complete
  one, so the first poll after an outage catches up on the whole gap. Games more than
  three hours old are stored and counted without being posted.

## The web page

`web/` is a separate Next.js app with a public front page (sample data), Terms and Privacy
pages, and one private page per server. Someone who manages a server runs `/webpage` in
Discord to get the link, replace it, or turn the page off.

The bot and the page point at each other. While a server's page is on, every command
ends with a link to the matching part of it: `/profile` opens that player's card,
`/records` opens the records. Squad reports, recaps, weekly awards and new-record alerts
carry a button instead.

The page keeps every moment card in the binder, and each player's own card, records, the weekly
goal and the latest games.

Reports, recaps, rank-ups, weekly awards and most commands are pictures the site draws. While a
server's page is off, or the site does not answer, they are text.

The page links back to those reports in Discord and shows the command behind each section.

It is live at <https://rift-recap-gray.vercel.app>, as the Vercel project `rift-recap` with
**Root Directory** set to `web`. Pushing to GitHub does not update it. To deploy a change, run
this from the repository root, never from `web/`:

```bash
npx vercel deploy --prod --project rift-recap
```

`.vercelignore` lists the only files that are uploaded; without it `.env` would be sent too.
The public pages need no configuration. The private pages need one variable, set in Vercel:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Supabase → Connect → **Transaction pooler** (Vercel has no IPv6) |

Do not give it the Riot key or the Discord token. Then set `WEB_BASE_URL` on the bot to the
page's address, redeploy the bot, and run `npm run commands:register` once.

To work on it locally: `cd web && npm install && DATABASE_URL=... npm run dev`, then open
<http://localhost:3100>.

## Adding it to more servers

Riot allows a personal API key for a small private group and not for public use, so the bot
is not open to new servers yet. [docs/riot-production-key.md](docs/riot-production-key.md)
has what is needed to change that.

## Commands

| Script | What it does |
| --- | --- |
| `npm run dev` | Run the bot with reload, loading `.env` |
| `npm start` | Run the bot (env comes from the host, not `.env`) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Run the test suite once |
| `npm run test:watch` | Tests in watch mode |
| `npm run db:generate` | Regenerate the Prisma client after a schema change |
| `npm run db:migrate` | Create and apply a migration (development) |
| `npm run db:deploy` | Apply existing migrations (production) |
| `npm run db:studio` | Browse the database |
| `npm run commands:register` | Push slash command definitions to Discord |
| `npm run rescore` | Recompute every performance score after a formula change |
| `npm run moments:backfill` | Hand out the cards old games earned, posting nothing |
| `npm run stories:backfill` | Read how stored games went from their timelines, posting nothing |
| `npm run friends:backfill` | Add old games friends shared in other modes, posting nothing |
| `npm run preview` | Draw one of everything from sample data into `preview/` |
| `npm run backup` | Save the whole database to `~/Rift-Recap-Backups`, keeping the newest 30 |
| `npm run backup:restore -- <file>` | Put a backup into the empty, migrated database in `RESTORE_DATABASE_URL` |

---

## Working on this with someone else

- **Use your own Riot key.** Keys are tied to a Riot account and cannot be shared.
- **Use a separate Discord application for development.** Two processes running the same
  bot token both receive every event, which means doubled posts.
- **Re-run `npm install` after pulling a schema change**, or `npm run db:generate` on its
  own, so the generated client matches `schema.prisma`.

---

## A note on scope

This bot is post-game only. It never surfaces live information or advises players during a
match, every badge and award is positive, and the 0–10 number it reports is a performance
score for a single game — not a player rating, MMR or Elo. Only players who opt in with
`/link` are tracked, and opposing players are never named. These constraints come from the
[Riot Developer API Policy](https://developer.riotgames.com/policies/general) and are
documented in [CLAUDE.md](CLAUDE.md).

## License

MIT — see [LICENSE](LICENSE).

---

Rift Recap isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot
Games or anyone officially involved in producing or managing Riot Games properties. Riot
Games, and all associated properties are trademarks or registered trademarks of Riot Games,
Inc.
