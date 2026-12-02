# Atmos — Security Audit

**Audit Date:** 2026-12-02  
**Scope:** Full repository inspection (`src-tauri/`, `installer/src-tauri/`, `src/`, `website/`, `.github/workflows/`, lockfiles, and updater/release configuration).  
**Method:** Direct inspection of source files, configuration manifests, and dependency audit outputs (`npm audit` = 0 vulnerabilities in root and `website/`).

---

## 1. Executive Summary

Atmos has a solid baseline: per-window Tauri 2 capabilities without wildcard filesystem or shell permissions, `withGlobalTauri: false`, parameterized SQLite queries via `rusqlite`, an embedded Ed25519/Minisign updater public key, and a strict website release service that avoids broken fallback download links.

However, several critical gaps increase Windows SmartScreen/Defender friction and leave defense-in-depth surfaces exposed:
1. **No Windows Authenticode signing** in the release pipeline (`signtool.exe` + RFC 3161 timestamping + publisher verification).
2. **Installer input/command hardening gaps** in `installer/src-tauri/src/lib.rs` (string-interpolated PowerShell scripts for folder picker/shortcuts, incomplete `validate_install_dir` checks, and unvalidated `launch_installed_app` path).
3. **No WebView navigation / new-window guard** in `src-tauri/src/lib.rs` or `installer/src-tauri/src/lib.rs`.
4. **SQLite resilience gaps** in `src-tauri/src/storage/sqlite.rs` and `migrations.rs` (missing `WAL` journal mode, `foreign_keys`, `busy_timeout`, transactional migration wrapping, and pre-migration backup).
5. **Updater channel & validation gaps** (no persistent HTTPS endpoint for `latest-beta.json`, and no automated tests for downgrade rejection or stable/beta cross-channel rejection).
6. **Missing Cloudflare Pages security headers** (`website/public/_headers`).
7. **Supply-chain & CI gaps** (mutable action tags instead of pinned commit SHAs, missing `permissions:` blocks, no `npm audit` / `cargo audit` / SBOM / provenance attestation, and no Dependabot config).

---

## 2. Subsystem Findings

### 2.1 Tauri 2 Configuration & Capabilities
- **Files inspected:** `src-tauri/tauri.conf.json`, `src-tauri/capabilities/{default,companion,lockscreen,wallpaper}.json`, `installer/src-tauri/tauri.conf.json`, `installer/src-tauri/capabilities/default.json`.
- **Existing protections:**
  - `app.withGlobalTauri` is `false`.
  - Capabilities are scoped per window (`main`, `companion`, `lockscreen`, `wallpaper`); no wildcard `fs:*`, `shell:*`, or `http:*` permissions are granted.
  - Main app CSP: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src ipc: http://ipc.localhost https://ipc.localhost`.
- **Gaps & Risks:**
  - No `on_navigation` or `on_new_window` handler in Rust (`src-tauri/src/lib.rs`, `installer/src-tauri/src/lib.rs`) to enforce that WebViews only load `tauri://localhost` / `http://tauri.localhost` / `https://tauri.localhost` (and `http://localhost:1420` in `debug_assertions` dev builds).
  - External links are not routed through an explicit HTTPS-only validator.

### 2.2 Rust Commands & Installer (`src-tauri/src/commands/mod.rs`, `installer/src-tauri/src/lib.rs`)
- **Existing protections:**
  - `export_atmos_theme_file` sanitizes `theme.id` to ASCII alphanumeric, `-`, and `_` before joining with `download_dir` / `document_dir` / `app_data_dir`.
  - `validate_install_dir` rejects empty and relative paths.
- **Gaps & Risks:**
  - `installer/src-tauri/src/lib.rs`:
    - `pick_install_folder` and `create_shortcut` interpolate paths into PowerShell `-Command` strings. Passing values via environment variables (`Command::env`) eliminates script-injection risk.
    - `validate_install_dir` has a boolean bug (`normalized.trim_end_matches('\\') != "c:"`) and does not reject `..` traversal components, UNC paths (`\\server\share`), `C:\Windows\SysWOW64`, or `C:\Program Files*` (Atmos is a per-user installer).
    - `launch_installed_app(exe_path)` spawns any existing file path passed over IPC without verifying it is `Atmos.exe` inside a validated install directory.

### 2.3 Local Storage & SQLite (`src-tauri/src/storage/sqlite.rs`, `migrations.rs`)
- **Existing protections:**
  - All inspected queries use parameterized `params![...]` bindings.
  - Database resides in user-scoped `app_data_dir()` (`atmos.db`); no admin privileges required.
  - Schema migrations (`1..=3`) are tracked in `schema_migrations`.
- **Gaps & Risks:**
  - Missing `PRAGMA journal_mode = WAL;`, `PRAGMA synchronous = NORMAL;`, `PRAGMA foreign_keys = ON;`, and `PRAGMA busy_timeout = 5000;`.
  - Migrations are executed without an explicit transaction wrapper and without creating a pre-migration `.bak` copy when upgrading an existing database file.

### 2.4 Updater & Release Channels (`src-tauri/tauri.conf.json`, `src/services/updaterService.ts`)
- **Existing protections:**
  - Ed25519/Minisign public key is embedded in `src-tauri/tauri.conf.json`.
  - Endpoint is HTTPS-only (`https://github.com/LuxShar007/atmos-releases/releases/latest/download/latest.json`).
  - `updaterService.ts` blocks and classifies signature verification errors.
- **Gaps & Risks:**
  - Beta manifests (`latest-beta.json`) are attached per-tag rather than published to a persistent beta endpoint, and there is no channel/downgrade guard or automated test matrix covering stable-vs-beta isolation, downgrade blocking, invalid signatures, corrupted archives, offline checks, and missing manifests.

### 2.5 Website & Download Infrastructure (`website/`)
- **Existing protections:**
  - Zero third-party font or script CDNs; all screenshots/icons are served from `'self'`.
  - Only external network request is `https://api.github.com/repos/LuxShar007/atmos-releases/releases?per_page=15`.
  - `releaseService.ts` disables download buttons when `Atmos-Setup.exe` is absent rather than falling back to unverified URLs.
- **Gaps & Risks:**
  - Missing `website/public/_headers` for Cloudflare Pages (`Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`, `Strict-Transport-Security`).

### 2.6 GitHub Actions & Supply Chain (`.github/workflows/ci.yml`, `release.yml`)
- **Existing protections:**
  - `npm ci` enforces lockfile integrity; Rust `fmt`, `clippy -D warnings`, and tests run in CI and release.
  - `npm audit` reports `0` vulnerabilities in root and `website/` (`package-lock.json`).
- **Gaps & Risks:**
  - Missing top-level `permissions:` restrictions.
  - Third-party actions use mutable tags (`@v4`, `@v2`, `@v0`, `@stable`).
  - No `npm audit`, `cargo audit`, secret scanning, SBOM, or build provenance attestation.
  - No Windows Authenticode signing or fail-closed signing gate in `release.yml`.
