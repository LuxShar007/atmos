# Atmos — Tauri Updater & Signing Setup

Atmos uses `tauri-plugin-updater` (`v2.12.0`), `tauri-plugin-process` (`v2.3.1`), and `@tauri-apps/plugin-updater` to deliver signed Windows NSIS updates from GitHub Releases.

## 1. Generating the Signing Keypair (Local Only)

The founder must generate the updater keypair **locally on a secure machine** — never inside CI logs or committed to Git:

```powershell
npx tauri signer generate -w $HOME\.tauri\atmos-updater.key
```

This outputs:
- **Private key file:** `$HOME\.tauri\atmos-updater.key` (protected by your chosen password).
- **Public key string:** Printed once to the terminal (base64 minisign public key).

## 2. Configuring GitHub Secrets & Tauri Config

1. In GitHub **Repository Settings → Secrets and variables → Actions**, add:
   - `TAURI_SIGNING_PRIVATE_KEY`: Exact contents of `$HOME\.tauri\atmos-updater.key`.
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: The password used when generating the key.
2. In `src-tauri/tauri.conf.json`:
   - Replace `REPLACE_WITH_FOUNDER_PUBLIC_KEY` in `plugins.updater.pubkey` with the generated **public key**.
   - Replace `OWNER/REPOSITORY` in `plugins.updater.endpoints` with your actual GitHub owner and repository:
     ```json
     "endpoints": [
       "https://github.com/<OWNER>/<REPOSITORY>/releases/latest/download/latest.json"
     ]
     ```

## 3. Private Key Backup Procedure

> **CRITICAL:** If the original private key is lost, existing Atmos installations will reject all future updates because cryptographic signature verification cannot be bypassed.

- Store an encrypted copy of `atmos-updater.key` and its password in at least two independent offline/password-manager vaults (e.g., 1Password/Bitwarden + an encrypted offline USB drive).
- Never commit `.key` files, `.env` files, or secrets to Git.

## 4. Testing Automatic Updates End-to-End

Before announcing a public release, verify all 15 scenarios using a controlled test release (`v0.1.0` → `v0.1.1-rc.1` or `v0.1.1`):
1. Fresh installation via NSIS installer (`Atmos_0.1.0_x64-setup.exe`).
2. First launch creates `%APPDATA%\app.atmos.desktop\atmos.db` and renders normally.
3. **No update available:** Manual **Check for Updates** in Settings reports `Up to date`.
4. **Update available:** Startup check (after ~4.5s) and manual check detect newer version without blocking startup.
5. **Release notes:** Modal displays `Current`, `Available`, and release notes.
6. **Download progress:** Progress bar updates smoothly from `0%` to `100%`.
7. **Install & restart:** Clicking **Install and restart** runs passive NSIS install and relaunches into the new version.
8. **Invalid signature rejection:** Tampering with `.sig` or `latest.json` causes signature verification to fail and blocks installation.
9. **Offline & failed download:** Disconnecting network or returning 404 displays clean offline/manifest/download error states.
10. **Data preservation:** Existing SQLite settings, themes, widgets, and lyrics in `atmos.db` remain intact after upgrading from `0.1.0` to `0.1.1`.
