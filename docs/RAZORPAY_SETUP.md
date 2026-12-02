# Atmos Peach — Razorpay & Email Setup

## 1. Payment Flow
1. Browser submits email to `POST /api/peach/order`.
2. Cloudflare Pages Function creates a Razorpay Order using server-controlled `PEACH_PRICE_PAISE` and `PEACH_CURRENCY` and stores the order in Cloudflare D1 (`website/functions/schema.sql`).
3. Browser opens Razorpay Standard Checkout (`https://checkout.razorpay.com/v1/checkout.js`).
4. Browser sends payment callback to `POST /api/peach/verify` for HMAC-SHA256 signature verification.
5. Razorpay webhook (`POST /api/razorpay/webhook`) verifies `X-Razorpay-Signature` against the **raw request body**, enforces idempotency via `webhook_events`, confirms `captured` status and exact order amount/currency, provisions one perpetual 2-device Keygen license, and sends the license key via email.

## 2. Required Cloudflare Pages Secrets & Bindings
- **D1 Binding:** `PEACH_DB` (initialized with `website/functions/schema.sql`)
- **Pricing:** `PEACH_PRICE_PAISE`, `PEACH_CURRENCY` (e.g. `INR` or `USD`)
- **Razorpay:** `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- **Keygen (Server-side only):** `KEYGEN_ACCOUNT_ID`, `KEYGEN_ADMIN_TOKEN`, `KEYGEN_PEACH_POLICY_ID`
- **Transactional Email (Resend):** `EMAIL_API_KEY`, `EMAIL_FROM` (using a verified sender domain with SPF/DKIM)
- **Site URL:** `PUBLIC_SITE_URL`

## 3. Test Mode Before Live
Configure Razorpay Test Mode keys (`rzp_test_...`) and Keygen sandbox policy first, verify webhook delivery and email receipt end-to-end, then switch to live credentials.
