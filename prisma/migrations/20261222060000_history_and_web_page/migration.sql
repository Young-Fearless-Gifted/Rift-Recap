-- How far each player's ranked history has been read, so games played while the
-- bot was offline are caught up on. Null reads from the day they linked.
ALTER TABLE "players" ADD COLUMN "history_checked_at" TIMESTAMPTZ(6);

-- The private part of a server's web page address. Null means the page is off.
ALTER TABLE "guilds" ADD COLUMN "web_token" TEXT;
CREATE UNIQUE INDEX "guilds_web_token_key" ON "guilds"("web_token");

-- The server's name, for the title of its page.
ALTER TABLE "guilds" ADD COLUMN "name" TEXT;
