# Atmos — Desktop Experience Engine

> **Your desktop, in tune with your world.**
>
> *Provisional Name Notice: "Atmos" is an internal provisional project name and has not undergone commercial trademark clearance.*

Atmos is a privacy-first, open-core Windows desktop application built with **Tauri 2**, **Rust**, **React**, **TypeScript**, and **SQLite**. It transforms your Windows desktop into a calm, personal, audio-reactive workspace alongside Spotify, YouTube Music, Apple Music, VLC, and browsers.

---

## Key Capabilities

- **Atmosphere Engine:** Smooth, configurable 60 FPS ambient scenes (*Drift*, *Aurora*, *Still*, *Pulse*, *Focus*) with album-art color harmony, FPS capping, and reduced-motion support.
- **Pulse Engine:** Opt-in, local-only Windows WASAPI loopback audio analysis extracting RMS intensity, bass/mid/high bands, and a live waveform without ever saving or uploading audio samples.
- **Presence / Widget Engine:** Isolated floating desktop companion window and modular widgets (*Now Playing*, *Album Artwork*, *Ambient Clock*, *Focus Timer*, *Audio Waveform*, *Scene Switcher*, *Personal Quote*) with drag, resize, visibility controls, and SQLite persistence.
- **System Media Integration:** Real Windows `GlobalSystemMediaTransportControlsSessionManager` adapter surfacing active sessions, artwork, and capability-gated transport controls with zero fabricated metadata.
- **Scene Studio & Personal Modes:** Declarative `.atmos` theme customization, schema-validated import/export (zero script execution), and Personal Modes (*Listening*, *Studying*, *Gaming*, *Working*, *Personal*).
- **System Tray & Window Lifecycle:** Quick access to Atmos, companion overlay toggle, scene switching, and Pulse toggle.

---

## Quick Start

```powershell
npm install
npm run tauri dev
```

For environment prerequisites (MSVC / GNU toolchain notes, WebView2, testing commands), read [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

---

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Development Roadmap](docs/ROADMAP.md)
- [Privacy Architecture](docs/PRIVACY.md)
- [Contributing Guide](docs/CONTRIBUTING.md)
- [Development Setup](docs/DEVELOPMENT.md)

---

## License

Core source code is provided under the [Mozilla Public License 2.0 (MPL-2.0)](LICENSE), subject to final founder/legal review. Core desktop functionality is free forever.
