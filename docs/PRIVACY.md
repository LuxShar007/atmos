# Atmos Privacy Architecture

> **Note:** *Atmos* is a provisional internal project name and has not undergone commercial trademark clearance.

Atmos is built on a **local-first, privacy-by-design** principle. Your desktop environment, listening habits, and audio output never leave your machine.

---

## Core Commitments

1. **Zero Mandatory Accounts**
   - Atmos functions completely offline for all core features (Atmosphere Engine, Pulse Engine, Presence Widgets, Scene Studio, Personal Modes, Windows Media Control).
   - No login, registration, cloud sync, or license server is required.

2. **No Audio Recording, Saving, or Uploading**
   - When the Pulse Engine is active, Windows WASAPI loopback reads live PCM frames into an in-memory analysis buffer.
   - Only scalar and spectral visualization features (RMS intensity, peak, bass/mid/high band energies, and a 64-point downsampled waveform envelope) are extracted and sent over local IPC to the UI.
   - Raw audio buffers are overwritten and discarded immediately after each analysis frame.
   - Atmos never writes raw audio samples to disk, never captures microphone input, and never transmits audio data over the network.

3. **Explicit User Opt-In for Audio Capture**
   - WASAPI loopback capture is **disabled by default** on startup.
   - Capture starts only when the user explicitly toggles Pulse ON from the Pulse Engine view, Home quick controls, or System Tray.
   - Stopping or disabling Pulse immediately halts the capture thread and releases the Windows audio client.

4. **Zero Telemetry & Zero Hidden Network Requests**
   - Atmos includes no analytics SDKs, crash telemetry uploaders, or background update beacons.
   - Content Security Policy (CSP) in `src-tauri/tauri.conf.json` restricts document origins to local bundled resources (`'self'`) and safe inline/data image URIs for local album artwork thumbnails.

5. **Declarative Theme Security (`.atmos`)**
   - Theme packages (`.atmos` / `.atmos.json`) are strictly declarative JSON validated by both the Rust backend (`src-tauri/src/themes/validator.rs`) and TypeScript validator (`src/lib/themeValidator.ts`).
   - Themes cannot embed or execute JavaScript, CSS `@import` external URLs, arbitrary HTML, or native code.
   - File size limits, schema versioning, hex color validation, font allowlists, and numeric bounds are enforced before any theme is stored or applied.

6. **Transparent OS Integrations**
   - Windows Media Control uses `GlobalSystemMediaTransportControlsSessionManager` locally to read playback metadata and artwork from media apps on your PC.
   - No track history is logged externally or uploaded.
   - Local `.lrc`/`.txt` lyrics discovery (`%USERPROFILE%\Music`, `Music\Lyrics`, and SQLite track library) runs offline without network calls. Optional `lrclib.net` lookup for public time-synced `.lrc` timing is disabled by default and only executes when the user explicitly opts in or triggers a lookup.
