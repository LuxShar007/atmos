# Atmos — Known Limitations

1. **Home Display (`WallpaperView`) Layering:**
   Uses `HWND_BOTTOM` with `WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW | WS_EX_TRANSPARENT` rather than native Windows `Progman`/`WorkerW` behind-desktop-icons parenting.
2. **Live Lock Screen (`LockScreenView`):**
   Provides an in-app fullscreen always-on-top stage; it does not replace Windows' native `Win+L` (`LockApp.exe`) security lock screen.
3. **WebGPU vs WebGL2:**
   `hardwareCapabilities.ts` probes WebGPU adapter availability for diagnostics only; baseline scene rendering uses WebGL2 with automatic Canvas 2D fallback.
4. **Lyrics Word-Level Timing:**
   True per-word synchronization requires enhanced LRC `<mm:ss.xx>` tags; standard line-only `.lrc` files use character-weighted sweep estimation.
5. **Platform Support:**
   Media (GSMTC), audio loopback (WASAPI), global hotkeys, and installer packaging target Windows 10/11 (`x86_64`) only.
6. **Windows Authenticode Signing:**
   Initial releases are signed with Tauri's Ed25519 updater key (`minisign`), not a Windows Authenticode publisher certificate; SmartScreen may prompt until publisher signing (e.g. SignPath Foundation) is active.
7. **Live Auto-Update Verification:**
   End-to-end upgrade from an older installed `v0.1.0` build to a signed `v0.1.1+` `latest.json` on `LuxShar007/atmos-releases` has not yet been completed because `v0.1.1` is still staged as a draft on `LuxShar007/atmos`.
