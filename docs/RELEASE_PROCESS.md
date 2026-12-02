# Atmos — Release Process

## 1. Dual-Repository Architecture
- **Source Repository:** `LuxShar007/atmos` (source code, CI, signing workflows, website source)
- **Binary Release Repository:** `LuxShar007/atmos-releases` (public Windows installers, updater archives, `.sig`, `latest.json` / `latest-beta.json`, `SHA256SUMS.txt`)

## 2. Required GitHub Repository Secrets (`LuxShar007/atmos`)
- `TAURI_SIGNING_PRIVATE_KEY`: Minisign private key contents (never committed or printed)
- `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: Private key password
- `RELEASES_REPO_TOKEN`: Fine-grained PAT with `Contents: Read and write` scoped to `LuxShar007/atmos-releases` so CI can stage draft releases in the binary repo.

## 3. Incrementing Version
Keep `X.Y.Z` consistent across:
1. `package.json`
2. `src-tauri/Cargo.toml`
3. `src-tauri/tauri.conf.json`
4. `installer/package.json`
5. `installer/src-tauri/Cargo.toml`
6. `installer/src-tauri/tauri.conf.json`

## 4. Channels: Beta/RC vs. Stable
- **Beta / Release Candidate (`vX.Y.Z-rc.1`):** Any tag containing `-` is marked `--prerelease` and generates **`latest-beta.json`** instead of `latest.json`. Stable clients never see beta builds.
- **Stable (`vX.Y.Z`):** Generates **`latest.json`** pointing to `https://github.com/LuxShar007/atmos-releases/releases/download/vX.Y.Z/<archive>`.

## 5. Draft-First CI Pipeline & Manual Publication
1. Push tag `vX.Y.Z` (or `vX.Y.Z-rc.1`) to `LuxShar007/atmos`.
2. `.github/workflows/release.yml` runs `verify` (desktop frontend, website tests/build, Rust fmt/clippy/tests, version parity).
3. `release` builds signed NSIS updater artifacts, builds standalone `Atmos-Setup.exe`, verifies `latest.json` (or `latest-beta.json`) against `.sig` and archive presence, generates `SHA256SUMS.txt`, and stages a **Draft** release in `LuxShar007/atmos-releases` (aborting if a published release already exists for that tag).
4. **Manual Verification & Publish:** Download the draft `Atmos-Setup.exe` and updater archive, verify upgrade behavior, then manually click **Publish release** in `LuxShar007/atmos-releases`.

## 6. Rollback Procedure
- **Before publishing:** Delete the draft release and tag; fix and re-tag `vX.Y.Z`.
- **After publishing:** Mark the faulty release as **Pre-release** (or remove its `latest.json`) in `LuxShar007/atmos-releases` so `/releases/latest/download/latest.json` reverts to the previous stable release, then ship `vX.Y.(Z+1)`.
