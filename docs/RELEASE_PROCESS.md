# Atmos — Release Process

This document covers how to version, tag, build, verify, and publish a Windows release of **Atmos**.

## 1. Incrementing the Version

Before tagging a release, keep the version identical across all manifests:
1. `package.json` → `"version": "X.Y.Z"`
2. `src-tauri/Cargo.toml` → `version = "X.Y.Z"`
3. `src-tauri/tauri.conf.json` → `"version": "X.Y.Z"`
4. `website/src/config/release.ts` → `CURRENT_RELEASE.version`, `tag`, `LATEST_INSTALLER_URL`, and `CHANGELOG`

The GitHub Actions workflow validates that `package.json`, `Cargo.toml`, `tauri.conf.json`, and the pushed Git tag (`vX.Y.Z`) match exactly.

## 2. Preparing Release Notes

- Summarize user-facing changes, fixes, and known limitations in `website/src/config/release.ts` (`CHANGELOG`).
- When the draft GitHub Release is created by CI, paste or refine those release notes in the GitHub Release body (and in `latest.json` notes if customized) before publishing.

## 3. Testing Channel Before Stable

Always test a prerelease tag before publishing a stable release:
1. Tag a controlled test build such as `v0.1.1-rc.1`:
   ```bash
   git tag v0.1.1-rc.1
   git push origin v0.1.1-rc.1
   ```
2. GitHub Actions marks tags containing `-` as `prerelease: true` and creates a **Draft** release so `releases/latest/download/latest.json` for stable users is not overwritten prematurely.
3. Download and verify the prerelease installer on a clean Windows 10/11 machine, and test upgrading from the previous installed version.

## 4. Creating & Publishing a Stable Release Tag

1. Ensure `main` (or release branch) is clean and all local checks pass.
2. Create and push the semantic tag:
   ```bash
   git tag v0.1.1
   git push origin v0.1.1
   ```
3. Wait for `.github/workflows/release.yml`:
   - **Job 1 (`verify`):** Runs `npm ci`, `npm run typecheck`, `npm run lint`, `npm run test`, `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test`, and version-consistency verification.
   - **Job 2 (`release`):** Only runs if `verify` succeeds. Builds the Windows NSIS installer (`--bundles nsis`), signs updater artifacts with `TAURI_SIGNING_PRIVATE_KEY`, generates `latest.json` via `tauri-apps/tauri-action@v0`, generates `SHA256SUMS.txt`, and creates a **Draft** GitHub Release.
4. Open **GitHub → Releases**, review the uploaded `.exe`, `.nsis.zip`, `.sig`, `latest.json`, and `SHA256SUMS.txt` assets, verify release notes, and click **Publish release**.

## 5. How `latest.json` Is Generated

`tauri-apps/tauri-action@v0` automatically generates `latest.json` from the signed NSIS updater bundle (`.nsis.zip` + `.nsis.zip.sig`) and uploads it as a release asset at:
`https://github.com/<OWNER>/<REPOSITORY>/releases/latest/download/latest.json`

## 6. Recovering from a Failed Release

- **Failed CI build:** Fix the issue, delete the bad remote tag (`git push --delete origin vX.Y.Z` and `git tag -d vX.Y.Z`), and re-tag after the fix merges. Because releases are created as drafts, failed builds never reach end users.
- **Bad published release:** Immediately mark the faulty GitHub Release as **Pre-release** or delete its `latest.json` asset so `/releases/latest/download/latest.json` resolves to the previous known-good stable release, then ship `vX.Y.(Z+1)` as a clean forward fix.
