# Atmos Privacy Architecture

> **Note:** *Atmos* is a provisional product name and has not undergone commercial trademark clearance.

Atmos is designed to keep desktop personalization and media interaction local. Core functionality does not require an Atmos user account. Some optional features and Atmos Peach licensing make network requests to the providers described below.

## Local processing and storage

- Scenes, themes, widget layouts, personal modes, and application settings are stored locally in the app's SQLite database.
- Windows media-session metadata is read locally through Windows' media-session APIs. Atmos does not upload a listening history.
- Local `.lrc` / `.txt` lyric discovery and cached lyrics are stored and processed on the device.
- Theme files are declarative JSON. They are validated before import and cannot run scripts or native code.

## Audio privacy

- Pulse is disabled by default and begins only after the user enables it.
- Pulse uses Windows WASAPI loopback to analyse system output audio. It calculates visualization features in memory and sends those features to the local UI.
- Atmos does not record microphone input, save raw audio samples, or transmit audio samples to a network service. Raw analysis buffers are discarded after processing.

## Optional network connections

1. **Weather — Open-Meteo.** When the Weather widget is configured and refreshes, Atmos sends the configured city name to Open-Meteo's geocoding service and uses the returned coordinates to request a forecast. Atmos does not use GPS location for this feature.
2. **Online lyrics — LRCLIB.** Local lyric discovery is offline. Only when a user initiates an online lyric lookup does Atmos send track metadata (such as title and artist, and where available album/duration) to LRCLIB. Audio is not sent.
3. **Atmos Peach licensing — Keygen.** When a user activates, revalidates, or deactivates a Peach licence, Atmos contacts Keygen over HTTPS. The request includes the licence key and a one-way SHA-256 device fingerprint derived from the Windows machine identifier with an Atmos-specific salt, plus the Windows device name, to enforce the selected device limit. The raw Windows machine identifier is not sent as the fingerprint.
4. **Direct-download updates — GitHub Releases.** The direct-download edition checks the A5mos Studio release endpoint for signed update metadata and downloads an update only through the app's update flow. The Microsoft Store edition uses Store-managed updates and does not use the direct updater.

Third-party services receive the network request information necessary to provide their service (which may include connection metadata such as IP address). Their own privacy terms apply to those requests.

## Website services

The A5mos Studio website is separate from the Windows application. The website uses Vercel Analytics for page-view measurement and may direct customers to Paddle for checkout or billing management. Those website services are not embedded in the desktop app; payment details are handled by the payment provider rather than stored by Atmos.

## Telemetry

The Windows application does not include a general-purpose usage analytics SDK or upload raw audio. The specific optional service calls above are made for the feature being used; they should not be confused with a general telemetry or advertising profile.

## Contact

For product support or privacy questions, use the Contact & Support page on the official A5mos Studio website.
