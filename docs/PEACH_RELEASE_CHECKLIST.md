# Atmos Peach — Release & Launch Checklist

- [ ] Keygen account, three perpetual policies (`PEACH_1_DEVICE`, `PEACH_3_DEVICES`, `PEACH_5_DEVICES` with `maxMachines` 1, 3, 5), and Ed25519 public key configured.
- [ ] `ATMOS_KEYGEN_ACCOUNT_ID` and `ATMOS_KEYGEN_PUBLIC_KEY` set for desktop release builds (no admin tokens in client).
- [ ] Cloudflare D1 database `PEACH_DB` created and `website/functions/schema.sql` applied.
- [ ] Paddle Sandbox product (`Atmos Peach`) and three one-time Price IDs (`PADDLE_PRICE_ID_PEACH_1_DEVICE`, `PADDLE_PRICE_ID_PEACH_3_DEVICES`, `PADDLE_PRICE_ID_PEACH_5_DEVICES`) configured.
- [ ] Paddle Sandbox notification destination pointing to `https://<site>/api/paddle/webhook` (`transaction.completed`, `transaction.payment_failed`, `transaction.canceled`) tested end-to-end across all three tiers.
- [ ] Transactional email verified sender domain (SPF/DKIM) configured (`EMAIL_API_KEY`, `EMAIL_FROM`).
- [ ] Customer `/manage` device deactivation & Windows reinstall recovery tested.
- [ ] Desktop, website, and Rust test suites passing (`npm run test`, `cargo test`).
