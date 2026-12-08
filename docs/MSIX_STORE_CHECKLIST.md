# Atmos Microsoft Store MSIX — Pre-Submission & Functional Test Checklist

**Store Identity:**
- Product: `Atmos - Desktop Setup`
- Package Identity Name: `A5mosStudio.Atmos-DesktopSetup`
- Package Publisher: `CN=1734CE23-E4F3-40C6-8C9B-6AB76EAF7E48`
- Publisher Display Name: `A5mos Studio`
- Package Family Name: `A5mosStudio.Atmos-DesktopSetup_cxnk1mw6m4a6j`
- Store ID: `9P3LQK298PQ9`

## Automated Validation (CI + Local)
- [x] `msix/AppxManifest.xml` schema & identity validated (`scripts/package-msix.ps1 -ValidateManifestOnly`)
- [x] `tauri-plugin-updater` plugin registration disabled under `--no-default-features --features msix-store`
- [x] `cargo fmt --check`, `cargo clippy`, `cargo test` passed for both Direct and `msix-store` builds
- [x] `.github/workflows/msix-store.yml` builds `.msix` via Windows SDK `makeappx.exe` and verifies no `Atmos-Setup.exe`, PDBs, or secrets are bundled

## Manual Packaged-App Functional Checklist (Requires Real Sideloaded `.msix` on Windows 10/11)
1. **First Launch & Subsequent Launches:** Install test-signed `Atmos-DesktopSetup_1.1.0.0_x64.msix`, verify single-instance launch, tray icon, and relaunch.
2. **Startup Toggle & Windows Startup Settings:** Toggle *"Launch on startup"* in Atmos Settings; verify `AtmosStartupTask` appears and toggles cleanly in Windows **Settings → Apps → Startup**, and launches Atmos on logon.
3. **Settings & SQLite Persistence:** Change scenes, themes, and widgets; restart Atmos and verify `%LocalAppData%\Packages\A5mosStudio.Atmos-DesktopSetup_cxnk1mw6m4a6j\LocalCache\...` persists SQLite state.
4. **Lyrics, Artwork Cache & `peach.lic.dat` Persistence:** Confirm synced lyrics, artwork cache, and `peach.lic.dat` persist across restarts and package upgrades.
5. **Atmos Peach License Activation & Validation:** Activate a valid Peach key, verify 1/3/5-device enforcement, offline grace, and device deactivation.
6. **Wallpaper Rendering, Desktop Pinning & Click-Through:** Enable Wall/Desktop mode; verify `HWND_BOTTOM` pinning and `WS_EX_TRANSPARENT` hit-testing on bottom dock and widgets.
7. **WASAPI Audio Capture & SMTC Media Sessions:** Verify Pulse audio loopback reactivity and Spotify/system media controls work under `runFullTrust`.
8. **Shutdown, Restart & Upgrade:** Clean exit from tray, restart, and upgrade from `1.1.0.0` → newer `.msix` without data loss.
9. **No Direct NSIS Self-Updater:** Confirm the Store build never contacts GitHub Releases `latest.json` or launches `Atmos-Setup.exe`.
10. **Settings Updater Message:** Confirm **Settings → Software Updates** displays `"Managed by Microsoft Store"` with no *"Check for Updates"* button.
11. **Windows App Certification Kit (WACK):** Run `appcert.exe` (Windows SDK) against the installed `.msix` on a clean Windows 11 VM before Partner Center upload.
