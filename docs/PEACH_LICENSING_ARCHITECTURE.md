# Atmos Peach — Licensing Architecture

## 1. Provider & Abstraction
Atmos uses a `LicenseProvider` trait in `src-tauri/src/licensing/mod.rs` with `KeygenLicenseProvider` as the initial implementation (Keygen v1 public API).

- **Policy:** Perpetual (no expiry), `maxMachines: 2`, strict device-limit enforcement, Windows platform.
- **Client credentials:** Only `ATMOS_KEYGEN_ACCOUNT_ID` and `ATMOS_KEYGEN_PUBLIC_KEY` (Ed25519 public verification key) may be embedded in the desktop client. Administrative/product tokens (`KEYGEN_ADMIN_TOKEN`) remain strictly server-side in Cloudflare Pages Functions.

## 2. Local Verification & Offline Grace
1. On activation, `KeygenLicenseProvider` registers the Windows device fingerprint and verifies the signed certificate using `ring::signature::ED25519`.
2. The license envelope is encrypted with Windows DPAPI (`CryptProtectData` / `CryptUnprotectData`) and saved to `%APPDATA%\app.atmos.desktop\peach.lic.dat`.
3. On startup, Atmos verifies the Ed25519 signature and checks `validated_at` against the **30-day offline grace period** (`OFFLINE_GRACE_SECS = 30 * 86400`).
4. When online, Atmos revalidates in the background; temporary server outages (`5xx` / network error) do not invalidate an active license within the grace window.
5. Unsigned or tampered local files are rejected and revert cleanly to **Atmos Free**.

## 3. Backend Enforcement
All protected Tauri IPC commands in `src-tauri/src/commands/mod.rs` validate `state.license.require_entitlement(...)` independently of the React frontend.
