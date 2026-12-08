-- Atmos Peach Turso / SQLite Schema

CREATE TABLE IF NOT EXISTS customers (
  customer_id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  firebase_uid TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_firebase_uid
  ON customers(firebase_uid)
  WHERE firebase_uid IS NOT NULL;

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
  firebase_uid TEXT,
  claimed_at TEXT,
  claim_source TEXT, -- checkout | link_token
  status TEXT NOT NULL, -- pending | processing | fulfilled | failed
  keygen_license_id TEXT UNIQUE,
  delivery_status TEXT NOT NULL DEFAULT 'pending', -- pending | accepted | delivered | bounced | failed
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_peach_orders_firebase_uid
  ON peach_orders(firebase_uid);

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

CREATE TABLE IF NOT EXISTS account_link_tokens (
  token_hash TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  email TEXT NOT NULL,
  requested_by_uid TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_account_link_tokens_order
  ON account_link_tokens(order_id);

CREATE TABLE IF NOT EXISTS account_audit_events (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  firebase_uid TEXT NOT NULL,
  order_id TEXT,
  detail TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_audit_uid
  ON account_audit_events(firebase_uid);
