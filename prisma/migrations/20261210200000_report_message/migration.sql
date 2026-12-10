-- Where each squad report was posted, so a session recap can link back to it
-- and a game's alerts can reply to it. Null for games reported before this.
ALTER TABLE "squad_games" ADD COLUMN "report_channel_id" TEXT;
ALTER TABLE "squad_games" ADD COLUMN "report_message_id" TEXT;
