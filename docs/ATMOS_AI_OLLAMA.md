# Atmos AI — managed local runtime

Atmos AI manages its own local Ollama runtime on Windows. Users do not need to install the Ollama desktop application or run PowerShell commands.

## First launch

1. Open Atmos → Atmos AI.
2. Select **Initialize Atmos AI**.
3. Atmos downloads the official standalone Windows runtime from the Ollama GitHub release, verifies the published SHA-256 asset digest, and extracts it into the Atmos application-local data directory.
4. Atmos starts the runtime bound to `127.0.0.1:11434).
5. Atmos downloads the default `qwen2.5:3b` model and shows download progress.
6. Once the model is verified as installed, chat is enabled.

The runtime archive and model weights are downloaded separately from the Atmos installer. This keeps the application installer smaller and lets Atmos update its runtime independently. Model data is stored under Atmos application-local data in a dedicated `models` folder.

## Runtime lifecycle

- Atmos starts the managed runtime when the user initializes AI.
- The server is bound to loopback only; it is not exposed to the LAN.
- Atmos stops the child process when the application exits.
- Model downloads can be resumed by Ollama after an interrupted pull.
- No administrator rights or shell execution are required.

## What Atmos AI can control

The assistant can propose changes to the existing Atmos experience: switch among installed scenes, tune scene intensity/speed, enable or disable the desktop wallpaper, apply an installed theme or personal mode, adjust supported wallpaper visual settings, and control the current media session. It presents a proposed action list and waits for the user to press **Apply changes to Atmos**.

The model does not receive arbitrary shell, filesystem, registry, or process-execution access. Actions are restricted to the app's explicit command allowlist.

## Privacy and requirements

Chat requests and inference are sent to the local Ollama HTTP API on the same PC. Model files remain on the user's device. An internet connection is required for the initial runtime and model download; after setup, inference works locally.

The initial managed-runtime implementation targets Windows x64. The official Ollama release must publish a SHA-256 digest for the standalone archive; otherwise Atmos stops installation rather than downloading an unverifiable runtime.

## Current scope

This first integration controls existing Atmos scenes and wallpaper settings. It does not generate new wallpaper image files or implement voice transcription/speech output. Those require a separate local image-generation pipeline and speech stack, respectively.
