CREATE TABLE analytics_sessions (
  id TEXT PRIMARY KEY NOT NULL,
  token_hash TEXT NOT NULL,
  player_id TEXT NOT NULL,
  ip TEXT,
  started_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL,
  active_ms INTEGER NOT NULL DEFAULT 0,
  ended INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE INDEX analytics_sessions_started ON analytics_sessions (started_at);
--> statement-breakpoint
CREATE INDEX analytics_sessions_player ON analytics_sessions (player_id, started_at);
--> statement-breakpoint
CREATE TABLE analytics_settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);
