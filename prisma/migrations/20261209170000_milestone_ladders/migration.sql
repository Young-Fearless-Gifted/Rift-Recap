-- Milestones become rungs on a ladder.
--
-- The old design gave one milestone per champion first won on, so a profile
-- grew without limit: 22 rows in the first week of real play. The ladders in
-- `alertRules.ts` cap what a player can hold, and `/profile` shows only the
-- highest rung of each family.
--
-- FIRST_WIN_ON_CHAMPION stays in the enum on purpose. Its rows are real
-- history — they are what the channel announced at the time — so they are
-- kept and simply never rendered. TENTH_MVP and HUNDREDTH_GAME go: nothing
-- in the database ever reached them.
--
-- Postgres cannot drop a value from an enum in place, so the type is rebuilt
-- and the column re-pointed at it.

ALTER TYPE "MilestoneKey" RENAME TO "MilestoneKey_old";

CREATE TYPE "MilestoneKey" AS ENUM (
  'GAMES_PLAYED',
  'MVP_COUNT',
  'CHAMPION_POOL',
  'FIRST_WIN_ON_CHAMPION'
);

ALTER TABLE "milestones"
  ALTER COLUMN "key" TYPE "MilestoneKey" USING ("key"::text::"MilestoneKey");

DROP TYPE "MilestoneKey_old";
