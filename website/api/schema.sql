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
