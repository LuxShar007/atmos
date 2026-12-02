# Atmos Peach — Razorpay & Email Setup

## 1. Payment Flow
1. Browser submits email and selected tier (`PEACH_1_DEVICE`, `PEACH_3_DEVICES`, or `PEACH_5_DEVICES`) to `POST /api/peach/order`.
2. Cloudflare Pages Function resolves that tier's server-controlled price (`PEACH_1_DEVICE_PRICE_PAISE`, `PEACH_3_DEVICES_PRICE_PAISE`, `PEACH_5_DEVICES_PRICE_PAISE`), creates a Razorpay Order, and stores the order + tier in Cloudflare D1 (`website/functions/schema.sql`).
3. Browser opens Razorpay Standard Checkout (`https://checkout.razorpay.com/v1/checkout.js`).
4. Browser sends payment callback to `POST /api/peach/verify` for HMAC-SHA256 signature verification.
5. Razorpay webhook (`POST /api/razorpay/webhook`) verifies `X-Razorpay-Signature` against the **raw request body**, enforces idempotency via `webhook_events`, confirms `captured` status and exact order amount/currency, provisions one perpetual Keygen license using the matching tier policy (`KEYGEN_POLICY_PEACH_1_DEVICE`, `KEYGEN_POLICY_PEACH_3_DEVICES`, or `KEYGEN_POLICY_PEACH_5_DEVICES`), and sends the license key via email.

## 2. Required Cloudflare Pages Secrets & Bindings
- **D1 Binding:** `PEACH_DB` (initialized with `website/functions/schema.sql`)
- **Independent Tier Pricing:** `PEACH_1_DEVICE_PRICE_PAISE`, `PEACH_3_DEVICES_PRICE_PAISE`, `PEACH_5_DEVICES_PRICE_PAISE`, `PEACH_CURRENCY`
- **Razorpay:** `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- **Keygen (Server-side only):** `KEYGEN_ACCOUNT_ID`, `KEYGEN_ADMIN_TOKEN`, `KEYGEN_POLICY_PEACH_1_DEVICE`, `KEYGEN_POLICY_PEACH_3_DEVICES`, `KEYGEN_POLICY_PEACH_5_DEVICES`
- **Transactional Email (Resend):** `EMAIL_API_KEY`, `EMAIL_FROM` (verified sender domain with SPF/DKIM)
- **Site URL:** `PUBLIC_SITE_URL`

## 3. Test Mode Before Live
Configure Razorpay Test Mode keys (`rzp_test_...`) and Keygen sandbox policies first, verify webhook delivery and email receipt end-to-end for all three tiers, then switch to live credentials.
