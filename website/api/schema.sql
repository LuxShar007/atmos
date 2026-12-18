-- Atmos Peach Turso / SQLite Schema

CREATE TABLE IF NOT EXISTS customers (
  customer_id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS peach_orders (
  order_id TEXT PRIMARY KEY,
  paddle_transaction_id TEXT UNIQUE,
  paddle_customer_id TEXT,
  paddle_price_id TEXT,
  amount TEXT,
  currency TEXT,
  product TEXT NOT NULL,
  tier TEXT NOT NULL, -- PEACH_1_DEVICE | PEACH_3_DEVICES | PEACH_5_DEVICES
  max_devices INTEGER NOT NULL,
  email TEXT NOT NULL,
  status TEXT NOT NULL, -- pending | fulfilled | failed
  keygen_license_id TEXT UNIQUE,
  delivery_status TEXT NOT NULL DEFAULT 'pending', -- pending | accepted | delivered | bounced | failed
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS webhook_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  processed_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS manage_tokens (
  token_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER
);

CREATE TABLE IF NOT EXISTS activation_challenges (
  challenge_id TEXT PRIMARY KEY,
  purpose TEXT NOT NULL, -- activate | recover_key | rotate_recovery | manage_session
  order_id TEXT NOT NULL,
  keygen_license_id TEXT NOT NULL,
  email TEXT NOT NULL,
  device_fingerprint TEXT NOT NULL,
  otp_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  expires_at INTEGER NOT NULL,
  consumed_at INTEGER,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_activation_challenges_lookup
  ON activation_challenges (email, purpose, created_at);

CREATE TABLE IF NOT EXISTS peach_recovery_credentials (
  order_id TEXT PRIMARY KEY,
  keygen_license_id TEXT NOT NULL,
  recovery_hash TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  rotated_at TEXT
);

CREATE TABLE IF NOT EXISTS peach_device_tokens (
  token_hash TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  keygen_license_id TEXT NOT NULL,
  device_fingerprint TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  revoked_at TEXT
);

CREATE TABLE IF NOT EXISTS peach_security_events (
  event_id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  metadata_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
