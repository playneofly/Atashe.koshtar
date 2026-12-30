-- Phase 2 Cloudflare D1 schema: server-authoritative economy, promo codes & subscriptions
-- Pure SQLite / D1 compatible (no external KV required)

CREATE TABLE IF NOT EXISTS promo_codes (
  code TEXT PRIMARY KEY,
  amount INTEGER NOT NULL,
  max_uses INTEGER,
  used_count INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  created_by TEXT
);

CREATE TABLE IF NOT EXISTS promo_redemptions (
  code TEXT NOT NULL,
  uid TEXT NOT NULL,
  amount INTEGER NOT NULL,
  redeemed_at INTEGER NOT NULL,
  PRIMARY KEY (code, uid),
  FOREIGN KEY (code) REFERENCES promo_codes(code) ON DELETE CASCADE,
  FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_promo_redemptions_uid ON promo_redemptions(uid);

CREATE TABLE IF NOT EXISTS subscriptions (
  uid TEXT PRIMARY KEY,
  sub_expires_at INTEGER NOT NULL,
  subscribed_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS daily_claims (
  uid TEXT NOT NULL,
  claim_type TEXT NOT NULL,
  day_key TEXT NOT NULL,
  claimed_at INTEGER NOT NULL,
  PRIMARY KEY (uid, claim_type, day_key),
  FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS economy_events (
  event_id TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  kind TEXT NOT NULL,
  delta INTEGER NOT NULL,
  meta_json TEXT,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_economy_events_uid_kind_time
  ON economy_events(uid, kind, created_at);
