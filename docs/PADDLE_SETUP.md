# Atmos Peach — Paddle Billing & Email Setup (Vercel)

## 1. Paddle Product Catalog (One Product, Three One-Time Prices)
In the **Paddle Sandbox** (and later Live) dashboard, create **one product** named **`Atmos Peach`** with **three separate one-time prices** (no subscriptions or recurring intervals):
- `Atmos Peach — 1 Device` (`PADDLE_PRICE_ID_PEACH_1_DEVICE`)
- `Atmos Peach — 3 Devices` (`PADDLE_PRICE_ID_PEACH_3_DEVICES`)
- `Atmos Peach — 5 Devices` (`PADDLE_PRICE_ID_PEACH_5_DEVICES`)

## 2. Payment & Fulfilment Flow
1. Browser submits email and selected tier (`PEACH_1_DEVICE`, `PEACH_3_DEVICES`, or `PEACH_5_DEVICES`) to `POST /api/peach/checkout` (`website/api/peach/checkout.ts`).
2. The Vercel Function resolves that tier's server-side Paddle Price ID, creates a pending purchase record in Turso (`website/api/schema.sql`), creates a Paddle Transaction (`collection_mode: "automatic"`) with `custom_data: { purchase_id, tier }`, and returns `transactionId`.
3. Browser initializes Paddle.js (`https://cdn.paddle.com/paddle/v2/paddle.js`) with `PADDLE_CLIENT_TOKEN` (and `Paddle.Environment.set("sandbox")` in Sandbox) and opens `Paddle.Checkout.open({ transactionId })`.
4. Paddle sends `transaction.completed` to `POST /api/paddle/webhook` (`website/api/paddle/webhook.ts`, with `bodyParser: false` for raw-body reading).
5. The webhook handler verifies `Paddle-Signature` (`ts=<unix>;h1=<hex>` HMAC-SHA256 over `${ts}:${rawBody}` with 300-second replay protection), determines the authoritative tier from the server-side Price ID mapping, checks `webhook_events` and `keygen_license_id` for idempotency, provisions one perpetual Keygen license (`KEYGEN_POLICY_PEACH_1_DEVICE`, `KEYGEN_POLICY_PEACH_3_DEVICES`, or `KEYGEN_POLICY_PEACH_5_DEVICES`), marks the purchase `fulfilled`, and emails the license key.

## 3. Required Vercel Environment Variables
- **Database (Turso SQLite):** `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`
- **Paddle:** `PADDLE_ENVIRONMENT` (`sandbox` initially), `PADDLE_API_KEY`, `PADDLE_CLIENT_TOKEN`, `PADDLE_WEBHOOK_SECRET`, `PADDLE_PRICE_ID_PEACH_1_DEVICE`, `PADDLE_PRICE_ID_PEACH_3_DEVICES`, `PADDLE_PRICE_ID_PEACH_5_DEVICES`
- **Keygen (Server-side only):** `KEYGEN_ACCOUNT_ID`, `KEYGEN_ADMIN_TOKEN`, `KEYGEN_POLICY_PEACH_1_DEVICE`, `KEYGEN_POLICY_PEACH_3_DEVICES`, `KEYGEN_POLICY_PEACH_5_DEVICES`
- **Transactional Email (Resend):** `EMAIL_API_KEY`, `EMAIL_FROM` (verified sender domain with SPF/DKIM)
- **Site URL:** `PUBLIC_SITE_URL` (`https://a5mos.vercel.app`)

Never mix Sandbox and Live Paddle credentials.
