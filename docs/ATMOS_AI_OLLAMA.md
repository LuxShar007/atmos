# Atmos AI — local Ollama setup

Atmos AI uses the Ollama service running on the same Windows PC. Prompts are sent to `http://127.0.0.1:11434`; no hosted AI key is required.

## Install and prepare

1. Install Ollama for Windows from https://ollama.com/download/windows.
2. Open PowerShell and run:

```powershell
ollama pull qwen2.5:3b
ollama list
```

3. Keep the Ollama app/service running while using Atmos.
4. Open Atmos → Atmos AI. The status indicator checks the local service and the selected model.

The default model is `qwen2.5:3b`. You can enter another installed Ollama model tag in the Model field.

## What Atmos AI can control

The assistant can propose changes to the existing Atmos experience: switch among installed scenes, tune scene intensity/speed, enable or disable the desktop wallpaper, apply an installed theme or personal mode, adjust supported wallpaper visual settings, and control the current media session. It presents a proposed action list and waits for the user to press **Apply changes to Atmos**.

The model does not receive arbitrary shell, filesystem, registry, or process-execution access. Actions are restricted to the app's explicit command allowlist.

## Privacy and local service

The chat request is sent to the local Ollama HTTP API. Ollama binds to localhost by default. Do not expose port 11434 to your LAN or the public internet for this integration.

If the app reports a connection/CORS error, confirm Ollama is running and that its allowed origins include the Tauri app origin. Ollama documents `OLLAMA_ORIGINS` for adding allowed origins; its defaults include `tauri://*`.

## Current scope

This first integration controls existing Atmos scenes and wallpaper settings. It does not generate new wallpaper image files or implement voice transcription/speech output. Those require a separate local image-generation pipeline and speech stack, respectively.
