# Atmos — Windows Public-Release Infrastructure

This document defines the release, code-signing, auto-update, and rollback strategy for public Windows distributions of **Atmos** (`app.atmos.desktop`, MPL-2.0).

## 1. Packaging & Targets

Atmos targets Windows 10/11 (`x86_64`) via Tauri v2 (`tauri.conf.json`):

- **MSI Installer:** `src-tauri/target/release/bundle/msi/Atmos_<version>_x64_en-US.msi`
- **NSIS Installer:** `src-tauri/target/release/bundle/nsis/Atmos_<version>_x64-setup.exe`
- **Portable Executable:** `src-tauri/target/release/atmos-desktop.exe`
- **WebView2 Runtime:** Requires Microsoft Edge WebView2 Evergreen Runtime (pre-installed on Windows 11; bootstrapped by NSIS/MSI on Windows 10).

> Note: Building the `.msi` and `-setup.exe` bundles requires WiX / NSIS + Windows SDK signing tools (`signtool.exe`) on a Windows release runner.

## 2. Authenticode Code-Signing Strategy

Unsigned Windows installers trigger Microsoft Defender SmartScreen ("Windows protected your PC"). Public releases should use one of two signing paths:

1. **Trusted Signing (Azure Trusted Signing) / Hardware-Backed EV or OV Certificate (`signtool.exe`):**
   - Preferred for CI/CD: Azure Trusted Signing (or DigiCert/Sectigo HSM/USB token) signs both `atmos-desktop.exe` and the `.msi` / `-setup.exe` installer with SHA-256 + RFC 3161 timestamping (`http://timestamp.digicert.com`).
   - Environment variables for Tauri/CI signing:
     - `TAURI_SIGNING_PRIVATE_KEY` & `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` (for Tauri updater `.sig` artifacts).
     - Authenticode certificate thumbprint / Azure Trusted Signing credentials configured in `tauri.conf.json` (`bundle.windows.certificateThumbprint` or `signCommand`).
2. **Pre-Signing / Beta Builds:**
   - Publish SHA-256 checksums (`SHA256SUMS.txt`) alongside GitHub Release artifacts so users can verify integrity before SmartScreen reputation builds.

## 3. Updater Strategy (`tauri-plugin-updater`)

Public releases should enable `tauri-plugin-updater` with Ed25519 signature verification:

- **Manifest Endpoint:** Static JSON (`latest.json`) hosted on GitHub Releases or a CDN over HTTPS:
  ```json
  {
    "version": "0.2.0",
    "notes": "Release notes summary",
    "pub_date": "2026-12-01T00:00:00Z",
    "platforms": {
      "windows-x86_64": {
        "signature": "<ed25519-signature-from-.sig>",
        "url": "https://github.com/<org>/atmos/releases/download/v0.2.0/Atmos_0.2.0_x64-setup.exe"
      }
    }
  }
  ```
- **Security Invariant:** Tauri verifies the Ed25519 signature of the downloaded installer against the embedded `pubkey` before executing the update; HTTP or unsigned manifests are rejected.
- **User Control:** Updates check passively on startup (or via Settings) and never forcibly restart while the user has active fullscreen/Lock Screen or Wallpaper sessions without confirmation.

## 4. Rollback & Recovery Plan

1. **Database & Settings Safety:**
   - SQLite migrations in `src-tauri/src/storage/migrations.rs` are additive and transactional.
   - `merge_settings_json` in `src-tauri/src/storage/sqlite.rs` preserves valid user fields even if a newer/older settings key is unrecognized, allowing safe downgrade without wiping preferences.
   - Before major schema upgrades (`version >= 4`), copy `%APPDATA%/app.atmos.desktop/atmos.db` to `atmos.db.bak`.
2. **Release Channel Rollback:**
   - If a regression is detected post-release, re-point `latest.json` to the last known-good signed tag (`vX.Y.Z`) and mark the faulty GitHub Release as **Pre-release / YankeD** with a notice.
   - Users can also downgrade cleanly by running the previous signed NSIS/MSI installer; user themes, lyrics, and settings in `%APPDATA%/app.atmos.desktop/` remain intact.

## 5. Pre-Release Gate Checklist

Every public release tag must pass:
1. `npm run typecheck`
2. `npm run lint`
3. `npm run test`
4. `cargo fmt --manifest-path src-tauri/Cargo.toml --check`
5. `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings`
6. `cargo test --manifest-path src-tauri/Cargo.toml`
7. `npx tauri build` (with Authenticode + Tauri updater signature verification)
8. Smoke test on clean Windows 11 VM: cold start, tray restore, WASAPI Pulse capture, GSMTC lyrics sync, `.atmos` theme import, multi-monitor wallpaper toggle, and v1->latest `atmos.db` upgrade.
