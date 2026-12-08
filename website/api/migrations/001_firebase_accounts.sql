-- Additive migration for Atmos Firebase Account System
-- Safe to run on existing atmos-production or sandbox Turso databases.
-- Does NOT drop, reset, or modify existing customer/order records.

ALTER TABLE customers ADD COLUMN firebase_uid TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_firebase_uid
  ON customers(firebase_uid)
  WHERE firebase_uid IS NOT NULL;

ALTER TABLE peach_orders ADD COLUMN firebase_uid TEXT;
ALTER TABLE peach_orders ADD COLUMN claimed_at TEXT;
ALTER TABLE peach_orders ADD COLUMN claim_source TEXT;
CREATE INDEX IF NOT EXISTS idx_peach_orders_firebase_uid
  ON peach_orders(firebase_uid);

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
