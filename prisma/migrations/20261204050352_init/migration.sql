-- CreateEnum
CREATE TYPE "Game" AS ENUM ('LOL', 'TFT');

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY');

-- CreateEnum
CREATE TYPE "Badge" AS ENUM ('MVP', 'DAMAGE_DEALER', 'VISION_KING', 'FRONTLINE', 'OBJECTIVE_HUNTER', 'PLAYMAKER', 'FARM_LORD');

-- CreateEnum
CREATE TYPE "RecordKey" AS ENUM ('HIGHEST_SCORE', 'MOST_KILLS', 'LONGEST_WIN_STREAK', 'MOST_MVPS');

-- CreateEnum
CREATE TYPE "MilestoneKey" AS ENUM ('TENTH_MVP', 'HUNDREDTH_GAME', 'FIRST_WIN_ON_CHAMPION');

-- CreateTable
CREATE TABLE "guilds" (
    "id" TEXT NOT NULL,
    "report_channel_id" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "guilds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "players" (
    "puuid" TEXT NOT NULL,
    "game_name" TEXT NOT NULL,
    "tag_line" TEXT NOT NULL,
    "next_poll_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_match_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "players_pkey" PRIMARY KEY ("puuid")
);

-- CreateTable
CREATE TABLE "guild_members" (
    "guild_id" TEXT NOT NULL,
    "discord_user_id" TEXT NOT NULL,
    "puuid" TEXT NOT NULL,
    "linked_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "guild_members_pkey" PRIMARY KEY ("guild_id","discord_user_id")
);

-- CreateTable
CREATE TABLE "matches" (
    "match_id" TEXT NOT NULL,
    "game" "Game" NOT NULL,
    "queue_id" INTEGER NOT NULL,
    "started_at" TIMESTAMPTZ(6) NOT NULL,
    "duration_s" INTEGER NOT NULL,
    "raw" JSONB NOT NULL,
    "processed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "matches_pkey" PRIMARY KEY ("match_id")
);

-- CreateTable
CREATE TABLE "performances" (
    "match_id" TEXT NOT NULL,
    "puuid" TEXT NOT NULL,
    "team_id" INTEGER NOT NULL,
    "win" BOOLEAN NOT NULL,
    "champion" TEXT NOT NULL,
    "role" "Role",
    "kills" INTEGER NOT NULL,
    "deaths" INTEGER NOT NULL,
    "assists" INTEGER NOT NULL,
    "damage_to_champions" INTEGER NOT NULL,
    "damage_taken" INTEGER NOT NULL,
    "vision_score" INTEGER NOT NULL,
    "creep_score" INTEGER NOT NULL,
    "gold_earned" INTEGER NOT NULL,
    "objective_takedowns" INTEGER NOT NULL,
    "kill_participation" DOUBLE PRECISION NOT NULL,
    "damage_share" DOUBLE PRECISION NOT NULL,
    "cs_per_minute" DOUBLE PRECISION NOT NULL,
    "gold_per_minute" DOUBLE PRECISION NOT NULL,
    "vision_per_minute" DOUBLE PRECISION NOT NULL,
    "placement" INTEGER,
    "score" DOUBLE PRECISION NOT NULL,
    "badge" "Badge",
    "is_mvp" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "performances_pkey" PRIMARY KEY ("match_id","puuid")
);

-- CreateTable
CREATE TABLE "squad_games" (
    "guild_id" TEXT NOT NULL,
    "match_id" TEXT NOT NULL,
    "team_id" INTEGER NOT NULL,
    "size" INTEGER NOT NULL,
    "is_full_squad" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "squad_games_pkey" PRIMARY KEY ("guild_id","match_id")
);

-- CreateTable
CREATE TABLE "rank_snapshots" (
    "id" TEXT NOT NULL,
    "puuid" TEXT NOT NULL,
    "queue" TEXT NOT NULL,
    "tier" TEXT NOT NULL,
    "division" TEXT NOT NULL,
    "lp" INTEGER NOT NULL,
    "captured_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rank_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "records" (
    "guild_id" TEXT NOT NULL,
    "record_key" "RecordKey" NOT NULL,
    "puuid" TEXT NOT NULL,
    "match_id" TEXT,
    "value" DOUBLE PRECISION NOT NULL,
    "set_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "records_pkey" PRIMARY KEY ("guild_id","record_key")
);

-- CreateTable
CREATE TABLE "milestones" (
    "id" TEXT NOT NULL,
    "guild_id" TEXT NOT NULL,
    "puuid" TEXT NOT NULL,
    "key" "MilestoneKey" NOT NULL,
    "detail" TEXT NOT NULL DEFAULT '',
    "reached_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "milestones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "guild_id" TEXT NOT NULL,
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_game_at" TIMESTAMPTZ(6) NOT NULL,
    "recap_posted_at" TIMESTAMPTZ(6),

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session_matches" (
    "session_id" TEXT NOT NULL,
    "match_id" TEXT NOT NULL,

    CONSTRAINT "session_matches_pkey" PRIMARY KEY ("session_id","match_id")
);

-- CreateIndex
CREATE INDEX "players_next_poll_at_idx" ON "players"("next_poll_at");

-- CreateIndex
CREATE INDEX "guild_members_puuid_idx" ON "guild_members"("puuid");

-- CreateIndex
CREATE UNIQUE INDEX "guild_members_guild_id_puuid_key" ON "guild_members"("guild_id", "puuid");

-- CreateIndex
CREATE INDEX "matches_started_at_idx" ON "matches"("started_at");

-- CreateIndex
CREATE INDEX "performances_puuid_idx" ON "performances"("puuid");

-- CreateIndex
CREATE INDEX "performances_puuid_champion_idx" ON "performances"("puuid", "champion");

-- CreateIndex
CREATE INDEX "squad_games_guild_id_idx" ON "squad_games"("guild_id");

-- CreateIndex
CREATE INDEX "rank_snapshots_puuid_queue_captured_at_idx" ON "rank_snapshots"("puuid", "queue", "captured_at");

-- CreateIndex
CREATE INDEX "milestones_guild_id_puuid_idx" ON "milestones"("guild_id", "puuid");

-- CreateIndex
CREATE UNIQUE INDEX "milestones_guild_id_puuid_key_detail_key" ON "milestones"("guild_id", "puuid", "key", "detail");

-- CreateIndex
CREATE INDEX "sessions_guild_id_recap_posted_at_last_game_at_idx" ON "sessions"("guild_id", "recap_posted_at", "last_game_at");

-- CreateIndex
CREATE INDEX "session_matches_match_id_idx" ON "session_matches"("match_id");

-- AddForeignKey
ALTER TABLE "guild_members" ADD CONSTRAINT "guild_members_guild_id_fkey" FOREIGN KEY ("guild_id") REFERENCES "guilds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guild_members" ADD CONSTRAINT "guild_members_puuid_fkey" FOREIGN KEY ("puuid") REFERENCES "players"("puuid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performances" ADD CONSTRAINT "performances_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("match_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performances" ADD CONSTRAINT "performances_puuid_fkey" FOREIGN KEY ("puuid") REFERENCES "players"("puuid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "squad_games" ADD CONSTRAINT "squad_games_guild_id_fkey" FOREIGN KEY ("guild_id") REFERENCES "guilds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "squad_games" ADD CONSTRAINT "squad_games_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("match_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rank_snapshots" ADD CONSTRAINT "rank_snapshots_puuid_fkey" FOREIGN KEY ("puuid") REFERENCES "players"("puuid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records" ADD CONSTRAINT "records_guild_id_fkey" FOREIGN KEY ("guild_id") REFERENCES "guilds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records" ADD CONSTRAINT "records_puuid_fkey" FOREIGN KEY ("puuid") REFERENCES "players"("puuid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records" ADD CONSTRAINT "records_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("match_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "milestones" ADD CONSTRAINT "milestones_guild_id_fkey" FOREIGN KEY ("guild_id") REFERENCES "guilds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "milestones" ADD CONSTRAINT "milestones_puuid_fkey" FOREIGN KEY ("puuid") REFERENCES "players"("puuid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_guild_id_fkey" FOREIGN KEY ("guild_id") REFERENCES "guilds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_matches" ADD CONSTRAINT "session_matches_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_matches" ADD CONSTRAINT "session_matches_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("match_id") ON DELETE CASCADE ON UPDATE CASCADE;
