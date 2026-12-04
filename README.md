# Rift Recap

A Discord bot that watches your friend group's ranked League of Legends and TFT games and
talks about how everyone played, like an esports caster. It posts a squad report after each
game, instant highlight alerts, and a recap after each session, and keeps duo stats, server
records and milestones.

> **Status:** in development. The scaffold is in place; see the build plan in
> [CLAUDE.md](CLAUDE.md) for what works and what is still a stub.
>
> **Current scope is League of Legends.** TFT support is designed for but not being built
> yet — it comes once the League path works end to end.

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

### 4. Set up the database

Once M1 has landed the schema:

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

---

## Working on this with someone else

- **Use your own Riot key.** Keys are tied to a Riot account and cannot be shared.
- **Use a separate Discord application for development.** Two processes running the same
  bot token both receive every event, which means doubled posts.
- **Re-run `npm install` after pulling a schema change**, or `npm run db:generate` on its
  own, so the generated client matches `schema.prisma`.

---

## Stack

TypeScript on Node, [discord.js](https://discord.js.org/) v14, Postgres via
[Prisma](https://www.prisma.io/) 7 with the `pg` driver adapter, [Vitest](https://vitest.dev/)
for tests. The Riot API client, its sliding-window rate limiter and the min-heap poll
scheduler are written by hand rather than pulled from packages.

## A note on scope

This bot is post-game only. It never surfaces live information or advises players during a
match, every badge and award is positive, and the 0–10 number it reports is a performance
score for a single game — not a player rating, MMR or Elo. Only players who opt in with
`/link` are tracked, and opposing players are never named. These constraints come from the
[Riot Developer API Policy](https://developer.riotgames.com/policies/general) and are
documented in [CLAUDE.md](CLAUDE.md).

## License

MIT — see [LICENSE](LICENSE).
