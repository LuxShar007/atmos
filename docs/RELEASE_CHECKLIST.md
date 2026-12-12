# Atmos — Release Checklist

## 1. Pre-Tag Consistency
- [ ] Version matches across `package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, `installer/package.json`, `installer/src-tauri/Cargo.toml`, and `installer/src-tauri/tauri.conf.json`.
- [ ] `src-tauri/tauri.conf.json` retains the production `pubkey` and `https://github.com/LuxShar007/atmos-releases/releases/latest/download/latest.json`.

## 2. CI & Automated Checks
- [ ] Desktop: `npm ci`, `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`
- [ ] Website: `cd website && npm ci && npm run typecheck && npm run test && npm run build`
- [ ] Rust: `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test` (app + installer)

## 3. Draft Release Verification (`LuxShar007/atmos-releases`)
- [ ] `RELEASES_REPO_TOKEN`, `TAURI_SIGNING_PRIVATE_KEY`, and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` configured in `LuxShar007/atmos` Secrets.
- [ ] Draft release contains `Atmos-Setup.exe`, `*-setup.exe`, `*-setup.exe.sig`, `SHA256SUMS.txt`, and `latest.json` (or `latest-beta.json` for `-rc`/`-beta`).
- [ ] `latest.json` URL resolves to `https://github.com/LuxShar007/atmos-releases/releases/download/<tag>/<asset>`.
- [ ] Tested controlled RC upgrade from previous stable version before manual publication.


## 5. In-App Communication & User Guidance
- [ ] Header notification inbox and Help & Guide entry points verified in a packaged build.
- [ ] Guided tour verified with keyboard dismissal and Reduced Motion.
- [ ] Release announcements use new unique IDs in `src/components/AtmosCommunicationCenter.tsx`; update the bundled message copy alongside each release.
- [ ] Store build communicates Microsoft Store-managed updates only; direct build communicates signed updater behavior only.
- [ ] Confirm inbox read state remains local; do not add analytics or remote messaging dependencies without a separate privacy review.
