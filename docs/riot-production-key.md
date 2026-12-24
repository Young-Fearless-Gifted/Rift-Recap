# Opening Rift Recap to more servers

Checked against Riot's pages on December 21, 2026.

**A personal key does not cover a public bot.** Riot describes it as for the developer or a
small private community, and rules out public use for as long as a production application is
pending, open betas included. Two servers of friends fit that. Inviting strangers does not.
Riot gives no number for "small".

## Before applying

- [ ] **Turn off "Public Bot"** in the Discord Developer Portal, under Bot. It is on, so
      anyone with the bot's ID can add it today.
- [ ] **Deploy `web/` on a domain you own.** Riot requires a website even for a Discord bot,
      to see what it does and to read its Terms and Privacy Policy. GitHub is not accepted.
- [ ] **Read `/terms` and `/privacy` and make them yours.** They describe what the code does
      today, but they are a draft, not legal advice. Contact is GitHub issues; change it if
      you want something more private.
- [ ] **Update the bot's Discord profile:** a description of what it does, links to the Terms
      and Privacy pages, and Riot's notice (the footer text on every web page).
- [ ] **Update the existing personal registration** in Riot's portal to mention the web page.
      Riot asks for new features to be added there.

## Applying

1. At <https://developer.riotgames.com>, register a new product and choose the production
   option, for League of Legends. TFT needs its own application later.
2. Paste the description below and the web page's address.
3. Riot gives you a line of text to host on your site, to prove you own it. Save it as
   `web/public/riot.txt` (or the name Riot gives) and deploy. Without it the application is
   not processed.
4. Wait. The FAQ says up to three weeks, but Riot's December 2026 update says the queue is in
   the thousands and some people have waited over 12 months. It also names a rise in
   "vibe-coded apps and bot requests", so a working site and an exact description matter.

### Description to paste

> Rift Recap is a Discord bot for groups of friends who play ranked League of Legends
> together. After a ranked game ends, or a normal game two or more linked friends played as a
> team, it posts a recap in the channel the server chose: the
> result, each linked player's stats, and badges for what they did well. It also keeps
> server records, duo records and weekly awards.
>
> Players opt in one by one with /link and can leave with /unlink. Only linked players are
> named or shown. The other players in a match are used only to compare stats within that
> game.
>
> Everything is post-game. There is no live-game information and no advice during a game.
> The 0-10 performance score compares a player with the other nine in one finished game. A
> player's own card also shows their average per champion. It is not an MMR, Elo or skill
> rating, and players are never ranked by it. Nothing calls out a worst player, a losing
> streak or a demotion. There is no betting, and the bot is free.
>
> Endpoints: account-v1 (Riot ID to PUUID, once when a player links), match-v5 (match ids, and
> the match and timeline of finished games), league-v4 (rank after a ranked game). Each match is
> fetched once. Ranked games, and games linked friends played as a team, are stored. Requests go
> through a rate limiter that honors Retry-After.
>
> Each server can turn on a private web page showing the same information, reached by an
> unguessable link.

## After approval

- [ ] Replace `RIOT_API_KEY`, and raise `PERSONAL_KEY_LIMITS` in `src/riot/rateLimiter.ts` to
      the limits Riot grants (500 requests per 10 seconds and 30,000 per 10 minutes to start).
- [ ] Turn "Public Bot" back on and set `DISCORD_INVITE_URL` on the web page. The front page
      then shows an **Add to Discord** button.
- [ ] Add regions. The bot only talks to North America (`src/riot/routing.ts`).
- [ ] Then list it, for example on Discord's App Directory and top.gg.

## Sources

- Key types and limits: <https://developer.riotgames.com/docs/portal>
- Website, verification and review time: <https://developer.riotgames.com/docs/faqs>
- Required notice, registration, monetization: <https://developer.riotgames.com/policies/general>
- Queue length and changes planned for 2027: <https://developer.riotgames.com/devrel-update-december-2026.html>
