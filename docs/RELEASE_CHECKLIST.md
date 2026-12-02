# Atmos — Release Checklist

Run this checklist before tagging any stable or release-candidate build:

## 1. Version & Changelog Consistency
- [ ] `package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, `installer/package.json`, `installer/src-tauri/Cargo.toml`, and `installer/src-tauri/tauri.conf.json` share the exact target version (`X.Y.Z`).
- [ ] `website/src/config/release.ts` (`STABLE_FALLBACK_RELEASE` & `CHANGELOG`) reflects only published stable releases.

## 2. Automated Verification
- [ ] `npm run typecheck`
- [ ] `npm run lint`
- [ ] `npm run test`
- [ ] `npm run build`
- [ ] `cargo fmt --manifest-path src-tauri/Cargo.toml --check`
- [ ] `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings`
- [ ] `cargo test --manifest-path src-tauri/Cargo.toml`
- [ ] `cd website && npm ci && npm run typecheck && npm run test && npm run build`

## 3. Signing & Dual-Repo Distribution
- [ ] `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` are configured in `LuxShar007/atmos` Secrets.
- [ ] `src-tauri/tauri.conf.json` contains the matching `pubkey` and `https://github.com/LuxShar007/atmos-releases/releases/latest/download/latest.json`.
- [ ] Controlled `-rc.1` prerelease tested on an older installed version (`Check for Updates` → progress → signature verify → restart → SQLite data preserved) before publishing stable.
- [ ] `Atmos-Setup.exe`, signed `.nsis.zip` + `.sig`, `latest.json`, and `SHA256SUMS.txt` published on `LuxShar007/atmos-releases`.
