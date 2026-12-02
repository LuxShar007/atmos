# Atmos — Tauri Updater & Signing Setup

## 1. Established Production Trust Identity
- **Public Key:** Stored in `src-tauri/tauri.conf.json` (`plugins.updater.pubkey`). Do not rotate or replace casually; rotating the key requires a separate signed migration release.
- **Stable Endpoint:** `https://github.com/LuxShar007/atmos-releases/releases/latest/download/latest.json`
- **Beta / RC Isolation:** Prerelease tags (`vX.Y.Z-rc.N`) generate `latest-beta.json` so stable installations reading `latest.json` never receive prerelease builds.

## 2. Secrets Configuration (`LuxShar007/atmos`)
Add in **GitHub → `LuxShar007/atmos` → Settings → Secrets and variables → Actions**:
- `TAURI_SIGNING_PRIVATE_KEY`
- `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`
- `RELEASES_REPO_TOKEN` (PAT with `Contents: Read and write` on `LuxShar007/atmos-releases`)

Keep an encrypted offline backup of `%USERPROFILE%\.tauri\atmos-updater.key` and its password.

## 3. Controlled RC Test Plan (Pre-Stable Gate)
1. Ensure `RELEASES_REPO_TOKEN` and signing secrets are configured.
2. Install the published `v0.1.0` build (with the production `pubkey` baked in).
3. Tag `v0.1.1-rc.1` on `LuxShar007/atmos` to stage a draft prerelease in `LuxShar007/atmos-releases` with `latest-beta.json`.
4. Verify `Atmos-Setup.exe`, `.nsis.zip`, `.sig`, `SHA256SUMS.txt`, and `latest-beta.json` URLs & signatures.
5. Test upgrade from `v0.1.0` against the test channel (`Check for Updates`, progress bar, signature verification, restart, SQLite preservation, offline/error handling) before tagging `v0.1.1` stable.
