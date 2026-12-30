-- ErgoKeeb config.ergokeeb.com Visit & Usage Analytics (Cloudflare D1)
-- Apply via Cloudflare Dashboard -> D1 -> ergokeeb-stats -> Console,
-- or run: npx wrangler d1 execute ergokeeb-stats --remote --file=./schema.sql

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  day TEXT NOT NULL,
  visitor_hash TEXT NOT NULL,
  session_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  page TEXT NOT NULL DEFAULT '/',
  tab TEXT DEFAULT '',
  target TEXT DEFAULT '',
  meta_json TEXT DEFAULT '',
  country TEXT DEFAULT 'XX',
  referrer TEXT DEFAULT '',
  browser TEXT DEFAULT 'Other',
  os TEXT DEFAULT 'Other',
  device_type TEXT DEFAULT 'desktop',
  webhid INTEGER DEFAULT 0,
  theme TEXT DEFAULT 'dark',
  is_connected INTEGER DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_events_ts ON events(ts);
CREATE INDEX IF NOT EXISTS idx_events_day_type ON events(day, event_type);
CREATE INDEX IF NOT EXISTS idx_events_type_ts ON events(event_type, ts);
