# Atmos Development Guide

> **Provisional Name Notice:** *Atmos* is a provisional internal project name pending commercial clearance.

---

## 1. Prerequisites (Windows 11 / Windows 10)

1. **Node.js & npm**
   - Node.js 20+ (verified locally with Node v26.2.0 / npm 11.13.0).
2. **Microsoft Edge WebView2 Runtime**
   - Pre-installed on Windows 11 and modern Windows 10.
3. **Rust Toolchain (`rustup`)**
   - Rust 1.77.2+ (verified locally with `rustc 1.99.1`).
   - **Recommended for official releases & CI:** `x86_64-pc-windows-msvc` with Microsoft Visual Studio C++ Build Tools (*Desktop development with C++* + Windows 10/11 SDK).
   - **Alternative GNU Toolchain (`x86_64-pc-windows-gnu`):** Supported when a 64-bit MinGW-w64 / LLVM-MinGW C compiler (`x86_64-w64-mingw32-cc` / `clang`), `llvm-ar`, `dlltool`, and `windres` are configured, and `WebView2Loader.dll` is bundled alongside the executable.

---

## 2. Environment Setup

### Install Frontend Dependencies
```powershell
npm install
```

### Ensure Rust & Linker Tools are on PATH

If your shell uses the MSVC toolchain:
```powershell
rustup default stable-x86_64-pc-windows-msvc
```

If developing on a machine using the `x86_64-pc-windows-gnu` toolchain with LLVM-MinGW (e.g., `C:\tools\ghc-9.8.2\mingw\bin`):
```powershell
$env:PATH = "$env:USERPROFILE\.cargo\bin;C:\tools;C:\tools\ghc-9.8.2\mingw\bin;$env:PATH"
$env:CC_x86_64_pc_windows_gnu = "C:\tools\ghc-9.8.2\mingw\bin\x86_64-w64-mingw32-cc.exe"
$env:CXX_x86_64_pc_windows_gnu = "C:\tools\ghc-9.8.2\mingw\bin\x86_64-w64-mingw32-c++.exe"
$env:AR_x86_64_pc_windows_gnu = "C:\tools\ghc-9.8.2\mingw\bin\llvm-ar.exe"
```

---

## 3. Running Atmos Locally

### Full Desktop App (Tauri 2 + WebView2 + Rust Backend)
```powershell
npm run tauri dev
```

### Frontend-Only UI Inspection (Vite Dev Server)
```powershell
npm run dev
```
*Note: In standalone browser mode, native Windows Media Control (`GSMTC`), WASAPI audio loopback, system tray, and SQLite desktop storage report explicit unavailable/browser-preview states rather than simulating fake native audio or media.*

---

## 4. Verification & Quality Commands

```powershell
# Frontend checks
npm run typecheck
npm run lint
npm run test
npm run build

# Rust backend checks (inside src-tauri/)
cd src-tauri
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
```

### Production Build & Installer
```powershell
npm run tauri build
```
Built artifacts appear in `src-tauri/target/release/` (and `bundle/nsis/` or `bundle/msi/` when bundler tools are enabled).

---

## 5. Project Layout

- `src/` — React 19 + TypeScript + Tailwind CSS v4 + Motion frontend.
- `src-tauri/` — Tauri 2 + Rust core, SQLite migrations, audio DSP, and Windows platform adapters.
- `themes/` — Sample validated declarative `.atmos.json` theme packages.
- `packages/` — Declarative theme schema & future SDK workspace.
- `docs/` — Architecture, Roadmap, Privacy, Contributing, and Development guides.
- `.github/workflows/` — Windows runner CI pipeline.
