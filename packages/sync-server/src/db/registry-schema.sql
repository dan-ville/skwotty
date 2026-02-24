CREATE TABLE IF NOT EXISTS plugins (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  author TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  version TEXT NOT NULL,
  download_url TEXT NOT NULL,
  min_app_version TEXT NOT NULL DEFAULT '0.1.0',
  icon_url TEXT,
  homepage_url TEXT,
  downloads INTEGER NOT NULL DEFAULT 0,
  published_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_plugins_name ON plugins(name);
CREATE INDEX IF NOT EXISTS idx_plugins_downloads ON plugins(downloads DESC);
