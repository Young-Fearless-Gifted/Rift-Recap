-- Supabase can serve every table in this schema over a web API, to anyone holding
-- the project's public key. Nothing here uses that API, so this shuts it out.
--
-- The bot, the web page and Prisma sign in as the role that owns the tables, and
-- neither half of this applies to an owner. No row is read, changed or removed.

-- With row level security on and no policy written, other roles see no rows.
ALTER TABLE "guilds" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "players" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "guild_members" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "matches" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "performances" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "squad_games" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "rank_snapshots" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "records" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "milestones" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sessions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "session_matches" ENABLE ROW LEVEL SECURITY;
-- Prisma's own table. It is missing when migrations are replayed into an empty database.
ALTER TABLE IF EXISTS "_prisma_migrations" ENABLE ROW LEVEL SECURITY;

-- Take away the API roles' rights as well, on these tables and on any added later.
-- The roles exist only on Supabase, so another Postgres skips this.
DO $$
DECLARE
  api_role text;
  kind text;
BEGIN
  FOR api_role IN
    SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role')
  LOOP
    FOREACH kind IN ARRAY ARRAY['TABLES', 'SEQUENCES', 'FUNCTIONS'] LOOP
      EXECUTE format('REVOKE ALL ON ALL %s IN SCHEMA public FROM %I', kind, api_role);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON %s FROM %I', kind, api_role);
    END LOOP;
  END LOOP;
END
$$;
