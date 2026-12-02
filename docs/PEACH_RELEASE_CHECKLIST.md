# Atmos Peach — Release & Launch Checklist

- [ ] Keygen account, three perpetual policies (`PEACH_1_DEVICE`, `PEACH_3_DEVICES`, `PEACH_5_DEVICES` with `maxMachines` 1, 3, 5), and Ed25519 public key configured.
- [ ] `ATMOS_KEYGEN_ACCOUNT_ID` and `ATMOS_KEYGEN_PUBLIC_KEY` set for desktop release builds (no admin tokens in client).
- [ ] Cloudflare D1 database `PEACH_DB` created and `website/functions/schema.sql` applied.
- [ ] Final server-side prices configured (`PEACH_1_DEVICE_PRICE_PAISE`, `PEACH_3_DEVICES_PRICE_PAISE`, `PEACH_5_DEVICES_PRICE_PAISE`, `PEACH_CURRENCY`).
- [ ] Razorpay Test Mode order, signature verification, webhook (`payment.captured`), and Keygen license issuance tested end-to-end across all three tiers.
- [ ] Transactional email verified sender domain (SPF/DKIM) configured (`EMAIL_API_KEY`, `EMAIL_FROM`).
- [ ] Customer `/manage` device deactivation & Windows reinstall recovery tested.
- [ ] Desktop, website, and Rust test suites passing (`npm run test`, `cargo test`).
