-- More kinds of moment card, card frames and skins, a goal rank for `/road`,
-- where each card drop was posted, games typed in by hand, and Riot's count of
-- a season's games, so a new season can be told from a bad week.
--
-- Everything is added and nothing is changed, so the bot that is running now
-- keeps working while this goes in.

-- The type is rebuilt rather than extended, as in 20261209180000_more_records.
ALTER TYPE "MomentKey" RENAME TO "MomentKey_old";

CREATE TYPE "MomentKey" AS ENUM (
  'PENTAKILL',
  'HISTORY',
  'FOUR_DOWN',
  'THIEF',
  'STILL_BREATHING',
  'INVADER',
  'GUARDIAN',
  'OUTNUMBERED',
  'COMEBACK',
  'THE_WALL',
  'UNTOUCHABLE',
  'LIFELINE',
  'DRAGON_SLAYER',
  'MENACE',
  'EVERYWHERE',
  'NIGHT_LIGHT',
  'LEAVE_ME_ALONE',
  'LOCKED_IN'
);

ALTER TABLE "moments" ALTER COLUMN "kind" TYPE "MomentKey" USING ("kind"::text::"MomentKey");
ALTER TABLE "guild_members" ALTER COLUMN "card_title" TYPE "MomentKey" USING ("card_title"::text::"MomentKey");

DROP TYPE "MomentKey_old";

-- CreateEnum
CREATE TYPE "CardFrame" AS ENUM ('BLUE', 'HOOD', 'CAUTION', 'FIRE', 'RAINBOW', 'GREEN', 'CANDY', 'CROWN', 'MIDNIGHT', 'PURPLE', 'JESTER', 'CIRCUS');

-- AlterTable
ALTER TABLE "guild_members" ADD COLUMN     "card_frame" "CardFrame",
ADD COLUMN     "card_skin" INTEGER,
ADD COLUMN     "goal_tier" TEXT;

-- AlterTable
ALTER TABLE "guilds" ADD COLUMN     "wrapped_year" INTEGER;

-- AlterTable
ALTER TABLE "moments" ADD COLUMN     "channel_id" TEXT,
ADD COLUMN     "cheers" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "message_id" TEXT;

-- AlterTable
ALTER TABLE "rank_snapshots" ADD COLUMN     "season_games" INTEGER;

-- AlterTable
ALTER TABLE "squad_games" ADD COLUMN     "cheers" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "typed_games" (
    "id" TEXT NOT NULL,
    "guild_id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "queue_id" INTEGER NOT NULL,
    "wins" INTEGER NOT NULL,
    "losses" INTEGER NOT NULL,
    "puuids" TEXT[],
    "played_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "typed_games_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "typed_games_session_id_idx" ON "typed_games"("session_id");

-- AddForeignKey
ALTER TABLE "typed_games" ADD CONSTRAINT "typed_games_guild_id_fkey" FOREIGN KEY ("guild_id") REFERENCES "guilds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "typed_games" ADD CONSTRAINT "typed_games_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Every table is shut to the Supabase API roles. See 20261222233000_lock_tables.
ALTER TABLE "typed_games" ENABLE ROW LEVEL SECURITY;
