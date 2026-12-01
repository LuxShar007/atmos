# Atmos — Code Signing & Windows Trust Strategy

## 1. Tauri Updater Signing vs. Windows Authenticode Signing

These are two separate cryptographic mechanisms:

| Mechanism | What It Verifies | Protects |
| --- | --- | --- |
| **Tauri Updater Signature** (Minisign Ed25519) | Verifies that an in-app update downloaded from `latest.json` was built with Atmos's private updater key. | Existing Atmos installations upgrading in-app. |
| **Windows Authenticode Signature** (X.509 Publisher Certificate) | Verifies the publisher's legal/organizational identity to Windows OS and Microsoft Defender SmartScreen. | First-time `.exe` / `.msi` downloads in Edge, Chrome, and Windows Explorer. |

> **Important:** Having a signed Tauri updater package does **not** make the Windows installer trusted by Windows Defender SmartScreen. Until Authenticode signing is configured, first-time users may see a SmartScreen prompt on the `.exe` installer.

## 2. First-Release Distribution Warning

Until a Windows Authenticode certificate is active:
- The Download page on the Atmos website includes a clear **Windows SmartScreen Notice** explaining that initial builds are unsigned by a Windows publisher certificate.
- Every GitHub Release publishes `SHA256SUMS.txt` so users can independently verify installer integrity via `Get-FileHash`.

## 3. SignPath Foundation (Open-Source Windows Code Signing)

Because **Atmos** is licensed under an OSI-approved open-source license (**MPL-2.0**), it is eligible to apply for free Windows code signing through the **SignPath Foundation** (`https://signpath.org/`):

### Eligibility & Preparation Checklist
1. **Public GitHub Repository:** Source code must be publicly hosted on GitHub under `MPL-2.0` (`LICENSE` present at repo root).
2. **Reproducible CI Builds:** All release artifacts must be built exclusively in GitHub Actions (`.github/workflows/release.yml`) from tagged commits—never uploaded from a local developer workstation.
3. **Clear Signing Policy:** Document in `SECURITY.md` / `README.md` that SignPath signs only tagged CI artifacts from the official repository.
4. **Application Steps:**
   - Apply at `https://about.signpath.io/product/open-source` once the public GitHub repository and initial tagged CI workflow are live.
   - Once approved, integrate `signpath/github-action-submit-signing-request` into `.github/workflows/release.yml` to sign `atmos-desktop.exe` and the NSIS setup executable before uploading to GitHub Releases.

### Alternative Paid Path
- **Azure Trusted Signing** or an **OV/EV Code Signing Certificate** (`signtool.exe` with RFC 3161 timestamping) if immediate signing is needed outside SignPath.
