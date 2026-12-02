# Atmos — Windows Code Signing & Packaging Order

## 1. Two Independent Signatures
Atmos uses **two separate signing layers** that serve different purposes:
1. **Windows Authenticode (`signtool.exe`):** Proves publisher identity to Windows, Microsoft Defender, and SmartScreen for PE binaries (`atmos.exe`, `atmos-setup.exe`, `WebView2Loader.dll`, `Atmos-Setup.exe`, and NSIS setup/uninstaller binaries).
2. **Tauri Ed25519/Minisign Updater Signature (`.sig`):** Verified inside `tauri-plugin-updater` using the embedded `pubkey` in `src-tauri/tauri.conf.json`. **Never replace or rotate this key unless intentionally migrating all users.**

## 2. Critical Packaging & Signing Order
Modifying a binary **after** a signature is applied invalidates that signature. The release workflow enforces this exact order:
1. Build and **Authenticode-sign** `atmos.exe` and `WebView2Loader.dll` (and `atmos-setup.exe` for the standalone installer) *before* packaging into the updater archive or NSIS wrapper.
2. Run Tauri NSIS bundling and **Tauri Ed25519 updater signing** (`TAURI_SIGNING_PRIVATE_KEY` + `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`) so `.sig` matches the final Authenticode-signed payload.
3. Build and **Authenticode-sign** `Atmos-Setup.exe` and any outer NSIS `.exe` artifacts.
4. Verify Authenticode signatures (`signtool verify /pa /v` + publisher subject check) and Tauri `.sig` / `latest.json` (or `latest-beta.json`) parity.
5. Generate `SHA256SUMS.txt` **last**, over the exact final signed artifacts.

## 3. Required GitHub Actions Secrets (`LuxShar007/atmos`)
- `WINDOWS_CODESIGN_CERTIFICATE`: Base64-encoded PFX/P12 code-signing certificate issued by a publicly trusted CA (never self-signed).
- `WINDOWS_CODESIGN_PASSWORD`: Password for the PFX certificate.
- `WINDOWS_CODESIGN_SUBJECT`: Expected certificate Subject/Publisher string verified after signing.
- `TAURI_SIGNING_PRIVATE_KEY` & `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: Existing Tauri updater signing credentials.
- `RELEASES_REPO_TOKEN`: Fine-grained PAT (`Contents: Read and write` on `LuxShar007/atmos-releases`).

## 4. Fail-Closed Production Policy
- **Local development builds:** May remain unsigned for fast iteration.
- **Public beta and stable CI releases (`.github/workflows/release.yml`):** Fail closed if `WINDOWS_CODESIGN_CERTIFICATE`, `WINDOWS_CODESIGN_PASSWORD`, or `WINDOWS_CODESIGN_SUBJECT` is missing, or if `signtool verify` fails.
