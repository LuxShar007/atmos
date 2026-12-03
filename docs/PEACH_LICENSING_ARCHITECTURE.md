# Atmos Peach — Licensing Architecture

## 1. Provider & Three-Tier Policy Model
Atmos uses a `LicenseProvider` trait in `src-tauri/src/licensing/mod.rs` with `KeygenLicenseProvider` as the initial implementation (Keygen v1 public API).

Because Keygen enforces machine limits per **Policy**, Atmos Peach uses three perpetual Keygen policies (no expiry, `strict: true`):
- `PEACH_1_DEVICE` → `KEYGEN_POLICY_PEACH_1_DEVICE` (`maxMachines: 1`)
- `PEACH_3_DEVICES` → `KEYGEN_POLICY_PEACH_3_DEVICES` (`maxMachines: 3`)
- `PEACH_5_DEVICES` → `KEYGEN_POLICY_PEACH_5_DEVICES` (`maxMachines: 5`)

- **Client credentials:** Only `ATMOS_KEYGEN_ACCOUNT_ID` and `ATMOS_KEYGEN_PUBLIC_KEY` (Ed25519 public verification key) may be embedded in the desktop client. Administrative tokens (`KEYGEN_ADMIN_TOKEN`) remain strictly server-side in Cloudflare Pages Functions.

## 2. Local Verification & Offline Grace
1. On activation, `KeygenLicenseProvider` registers the Windows device fingerprint, fetches active machines from Keygen, binds `tier` and `max_devices` into `SignedLicenseCertificate`, and verifies the Ed25519 signature using `ring::signature::ED25519`.
2. The license envelope is encrypted with Windows DPAPI (`CryptProtectData` / `CryptUnprotectData`) and saved to `%APPDATA%\app.atmos.desktop\peach.lic.dat`.
3. On startup, Atmos verifies the Ed25519 signature and checks `validated_at` against the **30-day offline grace period** (`OFFLINE_GRACE_SECS = 30 * 86400`).
4. When online, Atmos revalidates in the background; temporary server outages (`5xx` / network error) do not invalidate an active license within the grace window.
5. Unsigned or tampered local files are rejected and revert cleanly to **Atmos Free**.

## 3. Backend Enforcement & Future Upgrades
- All protected Tauri IPC commands in `src-tauri/src/commands/mod.rs` validate `state.license.require_entitlement(...)` independently of the React frontend.
- `peach_orders` records `order_id` (`purchaseId`), `paddle_transaction_id`, `paddle_price_id`, `tier`, `max_devices`, and `keygen_license_id`, enabling future tier upgrades (e.g. `PEACH_1_DEVICE` → `PEACH_3_DEVICES` / `PEACH_5_DEVICES`) by updating the Keygen license policy/maxMachines without changing client code.
