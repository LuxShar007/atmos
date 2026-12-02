# Atmos — Security Architecture

This document explains Atmos's defense-in-depth security model and clearly separates the roles of each trust mechanism.

## 1. Trust Mechanisms & Their Distinct Roles

| Mechanism | What It Protects | How Atmos Implements It |
| --- | --- | --- |
| **Authenticode Signing** | Windows OS & SmartScreen publisher identity, binary integrity of `.exe`/`.dll` on disk | `signtool.exe` with SHA-256 digest + RFC 3161 timestamp (`WINDOWS_CODESIGN_CERTIFICATE`) |
| **Tauri Updater Signing** | In-app auto-updater payload authenticity | Ed25519/Minisign signature (`.sig`) verified against `pubkey` in `src-tauri/tauri.conf.json` |
| **SHA-256 Integrity Checks** | Independent user verification of downloaded files | `SHA256SUMS.txt` generated from the final signed release artifacts |
| **Build Provenance** | Verifiable link between source commit, GitHub Actions build, and artifacts | GitHub Actions `actions/attest-build-provenance` + CycloneDX/SPDX SBOM |
| **Windows SmartScreen Reputation** | Windows execution trust for downloaded installers | Built over time via consistent Authenticode certificate identity and clean downloads |
| **Browser Website Reputation** | Safe download origin without deceptive redirects or mixed content | HTTPS-only URLs, strict Cloudflare Pages `_headers` CSP, verified official `atmos-releases` links |

## 2. Application Isolation (Tauri 2)
- **Per-window capabilities:** `main`, `companion`, `lockscreen`, and `wallpaper` each have dedicated JSON capability files with no wildcard `fs:*` or `shell:*` permissions.
- **WebView boundary:** `withGlobalTauri: false`, strict CSP (`script-src 'self'`), and Rust-side `on_navigation` / `on_new_window` guards blocking untrusted origins inside WebViews.
- **Per-user footprint:** Atmos installs under `%LOCALAPPDATA%\Atmos` and stores data in `%APPDATA%\app.atmos.desktop\atmos.db` without requiring administrator elevation.

## 3. Local Data Protection (SQLite)
- All SQLite queries use parameterized bindings (`rusqlite::params!`).
- Connection pragmas enforce `journal_mode = WAL`, `synchronous = NORMAL`, `foreign_keys = ON`, and `busy_timeout = 5000`.
- Schema migrations run inside explicit SQLite transactions with a pre-migration `.bak` copy when upgrading an existing database.
- Atmos is offline-first: no cloud account system, no telemetry, and no stored authentication secrets.

## 4. Updater Channel Isolation
- **Stable channel:** Consumes `https://github.com/LuxShar007/atmos-releases/releases/latest/download/latest.json` and rejects prerelease/beta versions and downgrades.
- **Beta / RC channel:** Consumes `https://github.com/LuxShar007/atmos-releases/releases/download/beta/latest-beta.json` (persistent beta manifest pointer) and per-tag prerelease assets without ever altering stable `latest.json`.
