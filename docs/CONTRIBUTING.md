# Contributing to Project Atmos

> **Provisional Name Notice:** "Atmos" is a provisional internal project name pending final trademark and commercial clearance.

Thank you for helping build **Atmos** — an open-core Windows desktop experience engine.

## Licensing

The core desktop application source code is intended for release under the **Mozilla Public License 2.0 (MPL-2.0)**, subject to final founder/legal review. See [LICENSE](../LICENSE).

- Core desktop experiences, scenes, local media integration, audio reactivity, widgets, and SQLite persistence remain free and open-source.
- Future optional ecosystem services (supporter features, cloud sync, creator marketplace) are kept strictly outside the core repository boundaries.

## Architecture Principles

1. **Strict Platform Adapter Separation**
   - Windows-specific APIs (`GlobalSystemMediaTransportControlsSessionManager`, WASAPI loopback, Win32 window tuning) live exclusively under `src-tauri/src/platform/windows/`.
   - Higher-level modules (`media/`, `audio/`, `commands/`) talk to platform-agnostic traits and data contracts so future macOS and Linux adapters can drop in cleanly.

2. **Typed Frontend <-> Rust Contracts**
   - Every Tauri command payload and event payload has matching Rust structs (`serde`) and TypeScript types (`src/types/contracts.ts`).
   - Do not use `any` in TypeScript or bypass linting rules.

3. **No Fake Functionality**
   - Never fabricate media metadata, fake audio waveforms, or stubbed lyrics responses disguised as working integrations.
   - Incomplete or disabled capabilities must surface explicit, honest status states.

4. **Security & Privacy**
   - Never log or persist raw audio samples.
   - Never execute scripts or untrusted code from `.atmos` themes.
   - Keep Tauri capability files (`src-tauri/capabilities/`) scoped per window (`main` vs `companion`) with least privilege.

## Pull Request Checklist

Before submitting a PR, verify locally:

```powershell
npm run lint
npm run typecheck
npm run test
npm run build
cd src-tauri
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
```

See [DEVELOPMENT.md](./DEVELOPMENT.md) for environment setup and Windows toolchain notes.
