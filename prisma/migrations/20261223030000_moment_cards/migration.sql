-- Moment cards, and how each player dressed up their own.

-- CreateEnum
CREATE TYPE "MomentKey" AS ENUM ('PENTAKILL', 'HISTORY', 'FOUR_DOWN', 'THIEF', 'UNTOUCHABLE', 'LEAVE_ME_ALONE', 'MENACE', 'EVERYWHERE', 'LOCKED_IN');

-- AlterTable
ALTER TABLE "guild_members" ADD COLUMN     "card_champion" TEXT,
ADD COLUMN     "card_quote" TEXT,
ADD COLUMN     "card_title" "MomentKey";

-- CreateTable
CREATE TABLE "moments" (
    "id" TEXT NOT NULL,
    "guild_id" TEXT NOT NULL,
    "match_id" TEXT NOT NULL,
    "puuid" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "kind" "MomentKey" NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "record" "RecordKey",
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "moments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "moments_guild_id_match_id_puuid_key" ON "moments"("guild_id", "match_id", "puuid");

-- CreateIndex
CREATE UNIQUE INDEX "moments_guild_id_number_key" ON "moments"("guild_id", "number");

-- AddForeignKey
ALTER TABLE "moments" ADD CONSTRAINT "moments_guild_id_fkey" FOREIGN KEY ("guild_id") REFERENCES "guilds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moments" ADD CONSTRAINT "moments_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("match_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moments" ADD CONSTRAINT "moments_puuid_fkey" FOREIGN KEY ("puuid") REFERENCES "players"("puuid") ON DELETE CASCADE ON UPDATE CASCADE;

-- Every table is shut to the Supabase API roles. See 20261222233000_lock_tables.
ALTER TABLE "moments" ENABLE ROW LEVEL SECURITY;
