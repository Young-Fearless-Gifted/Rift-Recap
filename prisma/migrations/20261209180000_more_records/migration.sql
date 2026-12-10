-- Six more server records.
--
-- The hall of fame tracked four things, all of which only moved when a game
-- happened to beat one. These add the rest of what `performances` already
-- stores, so "the stats we have so far" are actually on the board — most
-- notably MOST_GAMES, a career total that climbs with every tracked game.
--
-- Bests only, as ever: there is no key here for deaths, losses or a longest
-- losing run.
--
-- Nothing is removed, so existing rows keep their values. The type is still
-- rebuilt rather than extended in place, because ALTER TYPE ... ADD VALUE
-- has transaction rules that vary by server version and a migration that
-- works everywhere is worth four extra lines.

ALTER TYPE "RecordKey" RENAME TO "RecordKey_old";

CREATE TYPE "RecordKey" AS ENUM (
  'HIGHEST_SCORE',
  'MOST_KILLS',
  'MOST_ASSISTS',
  'MOST_DAMAGE',
  'HIGHEST_VISION',
  'BEST_CS_PER_MIN',
  'MOST_OBJECTIVES',
  'LONGEST_WIN_STREAK',
  'MOST_MVPS',
  'MOST_GAMES'
);

ALTER TABLE "records"
  ALTER COLUMN "record_key" TYPE "RecordKey" USING ("record_key"::text::"RecordKey");

DROP TYPE "RecordKey_old";
