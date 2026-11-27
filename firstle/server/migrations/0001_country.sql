ALTER TABLE analytics_sessions ADD COLUMN country TEXT;
--> statement-breakpoint
CREATE INDEX analytics_sessions_ip_started ON analytics_sessions (ip, started_at);
