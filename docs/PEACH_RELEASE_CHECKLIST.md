# Atmos Peach — Release & Launch Checklist

- [ ] Keygen account, perpetual 2-device Atmos Peach policy, and Ed25519 public key configured.
- [ ] `ATMOS_KEYGEN_ACCOUNT_ID` and `ATMOS_KEYGEN_PUBLIC_KEY` set for desktop release builds (no admin tokens in client).
- [ ] Cloudflare D1 database `PEACH_DB` created and `website/functions/schema.sql` applied.
- [ ] Razorpay Test Mode order, signature verification, webhook (`payment.captured`), and Keygen license issuance tested end-to-end.
- [ ] Transactional email verified sender domain (SPF/DKIM) configured (`EMAIL_API_KEY`, `EMAIL_FROM`).
- [ ] Final `PEACH_PRICE_PAISE` and `PEACH_CURRENCY` set on Cloudflare Pages.
- [ ] Customer `/manage` device deactivation & Windows reinstall recovery tested.
- [ ] Desktop, website, and Rust test suites passing (`npm run test`, `cargo test`).
