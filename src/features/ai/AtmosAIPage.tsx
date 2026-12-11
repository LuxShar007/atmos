import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { ArrowUp, Check, LoaderCircle, Mic, MicOff, Monitor, Sparkles, Trash2, Volume2, WandSparkles, Wifi, WifiOff, X } from "lucide-react";
import { motion } from "motion/react";
import type { AppSnapshot, MediaCommandAction, PersonalModeId, SceneId } from "@/types/contracts";

type Action =
  | { type: "set_scene"; sceneId: SceneId }
  | { type: "set_scene_options"; intensity?: number; speed?: number }
  | { type: "set_wallpaper"; enabled: boolean }
  | { type: "set_theme"; themeId: string }
  | { type: "set_mode"; modeId: PersonalModeId }
  | { type: "media"; action: MediaCommandAction }
  | { type: "update_settings"; patch: { reducedMotion?: boolean; qualityProfile?: "auto" | "power-saver" | "balanced" | "high-performance"; wallpaperDepthEnabled?: boolean; wallpaperAuraEnabled?: boolean; wallpaperCinematicEnabled?: boolean; wallpaperParticlesEnabled?: boolean; wallpaperParallaxIntensity?: number; screenEdgeLight?: "off" | "steady" | "beat-orbit" } };

interface AIResult { message: string; actions: Action[] }
interface ChatMessage { role: "user" | "assistant"; content: string }
interface RuntimeProgressEvent { phase: string; progress: number | null; message: string }

const CHAT_STORAGE_KEY = "atmos.ai.conversation.v1";
const MAX_STORED_MESSAGES = 24;

function readChatHistory(): ChatMessage[] {
  try {
    const raw = window.localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is ChatMessage =>
        Boolean(item) &&
        typeof item === "object" &&
        ((item as ChatMessage).role === "user" || (item as ChatMessage).role === "assistant") &&
        typeof (item as ChatMessage).content === "string",
      )
      .slice(-MAX_STORED_MESSAGES)
      .map((item) => ({ role: item.role, content: item.content.slice(0, 1800) }));
  } catch {
    return [];
  }
}
interface Props {
  active: boolean;
  reducedMotion: boolean;
  snapshot: AppSnapshot;
  onSelectScene: (id: SceneId) => void;
  onUpdateSceneOptions: (patch: { intensity?: number; speed?: number; albumArtTint?: boolean }) => Promise<void>;
  onToggleWallpaper: (enabled?: boolean) => Promise<void>;
  onSelectTheme: (id: string) => Promise<void>;
  onSelectMode: (id: PersonalModeId) => Promise<void>;
  onControlMedia: (action: MediaCommandAction) => Promise<void>;
  onUpdateSettings: (patch: Partial<AppSnapshot["settings"]>) => Promise<void>;
  presentation?: "page" | "floating";
  onClose?: () => void;
}

const OLLAMA_URL = "http://127.0.0.1:11434";
const DEFAULT_MODEL = "qwen2.5:3b";
const VOICE_MODEL = "frozenlab/qwen3-asr:0.6b";
const ACTIONS_HELP = [
  "set_scene(sceneId: drift|aurora|still|pulse|focus|notorious)",
  "set_scene_options(intensity: 0..1, speed: 0.25..2)",
  "set_wallpaper(enabled: boolean)",
  "set_theme(themeId: one of the provided themes)",
  "set_mode(modeId: listening|studying|gaming|working|personal)",
  "media(action: play|pause|next|previous)",
  "update_settings(patch: supported wallpaper and quality settings only)",
].join("\n");

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length)));
  }
  return window.btoa(binary);
}

async function audioBlobToWavBase64(blob: Blob): Promise<string> {
  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(await blob.arrayBuffer());
    const targetRate = 16_000;
    const ratio = decoded.sampleRate / targetRate;
    const outputLength = Math.max(1, Math.floor(decoded.length / ratio));
    const samples = new Float32Array(outputLength);
    const channels = Array.from({ length: decoded.numberOfChannels }, (_, index) => decoded.getChannelData(index));

    for (let index = 0; index < outputLength; index += 1) {
      const position = index * ratio;
      const left = Math.floor(position);
      const right = Math.min(decoded.length - 1, left + 1);
      const fraction = position - left;
      let mixed = 0;
      for (const channel of channels) {
        const sample = channel[left]! + (channel[right]! - channel[left]!) * fraction;
        mixed += sample / channels.length;
      }
      samples[index] = Math.max(-1, Math.min(1, mixed));
    }

    const bytes = new Uint8Array(44 + samples.length * 2);
    const view = new DataView(bytes.buffer);
    const writeTag = (offset: number, tag: string) => {
      for (let index = 0; index < tag.length; index += 1) bytes[offset + index] = tag.charCodeAt(index);
    };
    writeTag(0, "RIFF");
    view.setUint32(4, 36 + samples.length * 2, true);
    writeTag(8, "WAVE");
    writeTag(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, targetRate, true);
    view.setUint32(28, targetRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeTag(36, "data");
    view.setUint32(40, samples.length * 2, true);
    for (let index = 0; index < samples.length; index += 1) {
      const sample = samples[index]!;
      view.setInt16(44 + index * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    }
    return bytesToBase64(bytes);
  } finally {
    await context.close().catch(() => undefined);
  }
}

function parsePlan(raw: string, snapshot: AppSnapshot): AIResult {
  const parsed = JSON.parse(raw) as Partial<AIResult>;
  if (typeof parsed.message !== "string" || !Array.isArray(parsed.actions)) throw new Error("The model returned an invalid action plan. Try asking again.");
  const valid: Action[] = [];
  for (const item of parsed.actions.slice(0, 5)) {
    if (!item || typeof item !== "object" || typeof (item as {type?: unknown}).type !== "string") continue;
    const a = item as Record<string, unknown>;
    switch (a.type) {
      case "set_scene":
        if (["drift","aurora","still","pulse","focus","notorious"].includes(String(a.sceneId))) valid.push({type:"set_scene",sceneId:a.sceneId as SceneId});
        break;
      case "set_scene_options": {
        const intensity = typeof a.intensity === "number" && Number.isFinite(a.intensity) ? Math.max(0,Math.min(1,a.intensity)) : undefined;
        const speed = typeof a.speed === "number" && Number.isFinite(a.speed) ? Math.max(0.25,Math.min(2,a.speed)) : undefined;
        if (intensity !== undefined || speed !== undefined) valid.push({type:"set_scene_options",intensity,speed});
        break;
      }
      case "set_wallpaper":
        if (typeof a.enabled === "boolean") valid.push({type:"set_wallpaper",enabled:a.enabled});
        break;
      case "set_theme":
        if (typeof a.themeId === "string" && snapshot.themes.some(t=>t.theme.id===a.themeId)) valid.push({type:"set_theme",themeId:a.themeId});
        break;
      case "set_mode":
        if (["listening","studying","gaming","working","personal"].includes(String(a.modeId)) && snapshot.modes.some(m=>m.id===a.modeId)) valid.push({type:"set_mode",modeId:a.modeId as PersonalModeId});
        break;
      case "media":
        if (["play","pause","next","previous"].includes(String(a.action))) valid.push({type:"media",action:a.action as MediaCommandAction});
        break;
      case "update_settings": {
        if (!a.patch || typeof a.patch !== "object" || Array.isArray(a.patch)) break;
        const source = a.patch as Record<string, unknown>;
        const patch: Extract<Action,{type:"update_settings"}>["patch"] = {};
        if (typeof source.reducedMotion === "boolean") patch.reducedMotion=source.reducedMotion;
        if (["auto","power-saver","balanced","high-performance"].includes(String(source.qualityProfile))) patch.qualityProfile=source.qualityProfile as "auto"|"power-saver"|"balanced"|"high-performance";
        for (const key of ["wallpaperDepthEnabled","wallpaperAuraEnabled","wallpaperCinematicEnabled","wallpaperParticlesEnabled"] as const) if (typeof source[key] === "boolean") patch[key]=source[key];
        if (typeof source.wallpaperParallaxIntensity === "number" && Number.isFinite(source.wallpaperParallaxIntensity)) patch.wallpaperParallaxIntensity=Math.max(0,Math.min(1,source.wallpaperParallaxIntensity));
        if (["off","steady","beat-orbit"].includes(String(source.screenEdgeLight))) patch.screenEdgeLight=source.screenEdgeLight as "off"|"steady"|"beat-orbit";
        if (Object.keys(patch).length) valid.push({type:"update_settings",patch});
        break;
      }
    }
  }
  return { message: parsed.message.slice(0, 1800), actions: valid };
}

export function AtmosAIPage({
  active,
  reducedMotion,
  snapshot,
  onSelectScene,
  onUpdateSceneOptions,
  onToggleWallpaper,
  onSelectTheme,
  onSelectMode,
  onControlMedia,
  onUpdateSettings,
  presentation = "page",
  onClose,
}: Props) {
  const isFloating = presentation === "floating";
  const [prompt, setPrompt] = useState("");
  const [model] = useState(DEFAULT_MODEL);
  const [status, setStatus] = useState<"checking" | "offline" | "ready" | "thinking" | "installing" | "downloading">("checking");
  const [modelInstalled, setModelInstalled] = useState(false);
  const [setupProgress, setSetupProgress] = useState<number | null>(0);
  const [setupLabel, setSetupLabel] = useState("Preparing local AI");
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>(() => readChatHistory());
  const [response, setResponse] = useState("I can shape your Atmos scenes, wallpaper, visual settings, themes and music controls. Tell me the mood or the change you want.");
  const [plan, setPlan] = useState<Action[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [applied, setApplied] = useState(false);
  const [voiceModelInstalled, setVoiceModelInstalled] = useState(false);
  const [voiceSetupVisible, setVoiceSetupVisible] = useState(false);
  const [voiceDownloading, setVoiceDownloading] = useState(false);
  const [voiceProgress, setVoiceProgress] = useState<number | null>(0);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [voiceReplies, setVoiceReplies] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const voiceTimerRef = useRef<number | null>(null);


  const sceneNames = useMemo(() => snapshot.scene.activeSceneId, [snapshot.scene.activeSceneId]);
  const checkOllama = useCallback(async () => {
    setStatus("checking");
    setError(null);
    try {
      const runtime = await invoke<{ installed: boolean; running: boolean; modelInstalled: boolean; modelTag: string }>("ai_runtime_status");
      setModelInstalled(runtime.modelInstalled);
      setStatus(runtime.running ? "ready" : "offline");

      if (runtime.running) {
        try {
          const response = await fetch(`${OLLAMA_URL}/api/tags`, {
            signal: AbortSignal.timeout(5000),
          });
          if (response.ok) {
            const tags = await response.json() as { models?: Array<{ name?: string }> };
            setVoiceModelInstalled(Boolean(tags.models?.some((entry) =>
              entry.name === VOICE_MODEL || entry.name === "frozenlab/qwen3-asr:latest",
            )));
          } else {
            setVoiceModelInstalled(false);
          }
        } catch {
          setVoiceModelInstalled(false);
        }
      } else {
        setVoiceModelInstalled(false);
      }

      if (!runtime.running) {
        setError(runtime.installed
          ? "The local engine is installed but stopped. Start it to continue."
          : "The local Atmos engine needs a one-time setup.");
      } else if (!runtime.modelInstalled) {
        setError(`${runtime.modelTag} still needs to be downloaded before chat is available.`);
      }
    } catch (e) {
      setStatus("offline");
      setVoiceModelInstalled(false);
      setError(e instanceof Error ? e.message : "Atmos could not inspect its local AI runtime.");
    }
  }, []);

  const initializeAI = async () => {
    if (busy) return;
    setBusy(true); setError(null); setSetupProgress(2); setSetupLabel("Preparing the managed AI runtime");
    try {
      setStatus("installing"); setSetupLabel("Installing the verified local AI runtime");
      await invoke("ai_runtime_install");
      setSetupProgress(28);
      setStatus("downloading"); setSetupLabel(`Downloading ${model}`);
      const response = await fetch(`${OLLAMA_URL}/api/pull`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model, stream: true }),
        signal: AbortSignal.timeout(30 * 60 * 1000)
      });
      if (!response.ok || !response.body) throw new Error(`Model download failed (HTTP ${response.status}).`);
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, {stream:true});
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const item = JSON.parse(line) as {status?:string;completed?:number;total?:number;error?:string};
          if (item.error) throw new Error(item.error);
          if (item.total && item.completed !== undefined) setSetupProgress(28 + Math.round(item.completed / item.total * 72));
          if (item.status) setSetupLabel(item.status);
        }
      }
      if (buffer.trim()) {
        const finalItem = JSON.parse(buffer) as {status?:string;completed?:number;total?:number;error?:string};
        if (finalItem.error) throw new Error(finalItem.error);
        if (finalItem.total && finalItem.completed !== undefined) setSetupProgress(28 + Math.round(finalItem.completed / finalItem.total * 72));
      }
      const runtime = await invoke<{modelInstalled:boolean}>("ai_runtime_status");
      setModelInstalled(runtime.modelInstalled);
      if (!runtime.modelInstalled) throw new Error("The model download finished, but Atmos could not verify the installed model.");
      setSetupProgress(100); setStatus("ready"); setError(null);
    } catch (e) {
      setStatus("offline");
      setSetupProgress(0);
      setSetupLabel("Setup stopped — retry when your connection is stable");
      setError(e instanceof Error ? e.message : "Atmos AI setup could not be completed.");
    } finally { setBusy(false); }
  };

  const installVoiceModel = async () => {
    if (voiceDownloading || !modelInstalled) return;
    setVoiceDownloading(true);
    setVoiceProgress(0);
    setVoiceNotice(null);
    try {
      const response = await fetch(`${OLLAMA_URL}/api/pull`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: VOICE_MODEL, stream: true }),
        signal: AbortSignal.timeout(30 * 60 * 1000),
      });
      if (!response.ok || !response.body) {
        throw new Error(`Voice model download failed (HTTP ${response.status}).`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const item = JSON.parse(line) as { status?: string; completed?: number; total?: number; error?: string };
          if (item.error) throw new Error(item.error);
          if (item.total && item.completed !== undefined) {
            setVoiceProgress(Math.max(0, Math.min(100, Math.round(item.completed / item.total * 100))));
          }
        }
      }
      const tagsResponse = await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(5000) });
      if (!tagsResponse.ok) throw new Error("The speech model download finished, but its installation could not be verified.");
      const tags = await tagsResponse.json() as { models?: Array<{ name?: string }> };
      const installed = Boolean(tags.models?.some((entry) =>
        entry.name === VOICE_MODEL || entry.name === "frozenlab/qwen3-asr:latest",
      ));
      if (!installed) throw new Error("The speech model is not listed by the local engine yet. Please retry the download.");
      setVoiceModelInstalled(true);
      setVoiceProgress(100);
      setVoiceNotice("Offline voice input is ready.");
      setVoiceSetupVisible(false);
    } catch (e) {
      setVoiceNotice(e instanceof Error ? e.message : "The optional speech model could not be installed.");
    } finally {
      setVoiceDownloading(false);
    }
  };

  const transcribeVoice = async (blob: Blob) => {
    setTranscribing(true);
    setVoiceNotice("Transcribing on this PC…");
    try {
      const wavBase64 = await audioBlobToWavBase64(blob);
      const response = await fetch(`${OLLAMA_URL}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(120000),
        body: JSON.stringify({
          model: VOICE_MODEL,
          stream: false,
          messages: [{ role: "user", content: "", images: [wavBase64] }],
          options: { temperature: 0 },
        }),
      });
      if (!response.ok) throw new Error(`Local transcription failed (HTTP ${response.status}).`);
      const result = await response.json() as { message?: { content?: string }; error?: string };
      if (result.error) throw new Error(result.error);
      const transcription = (result.message?.content ?? "").split("<asr_text>").slice(1).join("<asr_text>").trim()
        || (result.message?.content ?? "").trim();
      if (!transcription) throw new Error("No speech was detected. Try speaking a little closer to the microphone.");
      setPrompt((current) => current.trim() ? `${current.trim()} ${transcription}` : transcription);
      setVoiceNotice("Transcription ready — review the text before sending.");
    } catch (e) {
      setVoiceNotice(e instanceof Error ? e.message : "Atmos could not transcribe that recording.");
    } finally {
      setTranscribing(false);
    }
  };

  const toggleVoiceInput = async () => {
    if (recording) {
      recorderRef.current?.stop();
      return;
    }
    if (!voiceModelInstalled) {
      setVoiceSetupVisible(true);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setVoiceNotice("Microphone recording is unavailable in this Windows WebView.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;
      audioChunksRef.current = [];
      const mimeType = ["audio/webm;codecs=opus", "audio/webm"].find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        setVoiceNotice("The microphone recording stopped unexpectedly.");
      };
      recorder.onstop = () => {
        if (voiceTimerRef.current !== null) {
          window.clearTimeout(voiceTimerRef.current);
          voiceTimerRef.current = null;
        }
        const audio = new Blob(audioChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        streamRef.current?.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        recorderRef.current = null;
        setRecording(false);
        if (audio.size > 0) void transcribeVoice(audio);
        else setVoiceNotice("No audio was captured. Try again.");
      };
      recorder.start(250);
      setRecording(true);
      setVoiceNotice("Listening · up to 45 seconds");
      voiceTimerRef.current = window.setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, 45_000);
    } catch (e) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setVoiceNotice(e instanceof Error ? e.message : "Microphone access was not granted.");
    }
  };

  const speakReply = (text: string) => {
    if (!("speechSynthesis" in window)) {
      setVoiceNotice("System speech output is unavailable on this device.");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1;
    utterance.pitch = 1;
    window.speechSynthesis.speak(utterance);
  };

  useEffect(() => () => {
    if (voiceTimerRef.current !== null) window.clearTimeout(voiceTimerRef.current);
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }, []);

  useEffect(() => {
    try {
      if (chatHistory.length) {
        window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(chatHistory.slice(-MAX_STORED_MESSAGES)));
      } else {
        window.localStorage.removeItem(CHAT_STORAGE_KEY);
      }
    } catch {
      // Keep the conversation available for this session when local storage is unavailable.
    }
  }, [chatHistory]);

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void listen<RuntimeProgressEvent>("atmos://ai-runtime-progress", (event) => {
      if (disposed) return;
      setStatus(event.payload.phase === "runtime-download" ? "downloading" : "installing");
      setSetupProgress(event.payload.progress);
      setSetupLabel(event.payload.message);
    }).then((stop) => {
      if (disposed) stop();
      else unlisten = stop;
    }).catch(() => {
      // Progress events are available in the desktop runtime; status polling remains a fallback.
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    if (active && !busy) void Promise.resolve().then(checkOllama);
  }, [active, busy, checkOllama]);


  const ask = async () => {
    const question = prompt.trim();
    if (!question || busy) return;
    setBusy(true); setStatus("thinking"); setError(null); setPlan([]); setApplied(false);
    try {
      if (!modelInstalled) throw new Error("Initialize Atmos AI and download its model before chatting.");
      const res = await fetch(`${OLLAMA_URL}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(120000),
        body: JSON.stringify({
          model,
          stream: false,
          format: "json",
          messages: [
            { role: "system", content: `You are Atmos AI, a local desktop atmosphere and wallpaper assistant. Be concise, creative, and practical. Suggest changes and request app actions only when useful. Never claim an action has happened. Return ONLY JSON matching { "message": string, "actions": Action[] }. Use at most 5 actions. Allowed actions:\n${ACTIONS_HELP}\nCurrent app state: ${JSON.stringify({ scene: snapshot.scene, settings: snapshot.settings, media: snapshot.media.activeSession, themes: snapshot.themes.map(t => ({id:t.theme.id,name:t.theme.name})), modes: snapshot.modes.map(m=>({id:m.id,name:m.name})) })}. Use exact IDs from this state. Keep numeric values in bounds. Do not invent IDs. For creative requests, explain your idea in message and provide a sensible action plan. If the request is ambiguous or risky, return no actions and ask a clarifying question. Do not change unrelated settings.` },
            ...chatHistory.slice(-10).map((message) => ({ role: message.role, content: message.content })),
            { role: "user", content: question }
          ],
          options: { temperature: 0.35, num_ctx: 4096 }
        })
      });
      if (!res.ok) throw new Error(`Ollama returned HTTP ${res.status}. Check that the selected model is installed.`);
      const data = await res.json() as { message?: { content?: string }; error?: string };
      if (data.error) throw new Error(data.error);
      const result = parsePlan(data.message?.content ?? "", snapshot);
      setResponse(result.message);
      setPlan(result.actions);
      setChatHistory((current): ChatMessage[] => [
        ...current,
        { role: "user" as const, content: question },
        { role: "assistant" as const, content: result.message },
      ].slice(-MAX_STORED_MESSAGES));
      setPrompt("");
      setStatus("ready");
    } catch (e) {
      setStatus("offline");
      setError(e instanceof Error ? e.message : "Atmos AI could not complete this request.");
    } finally { setBusy(false); }
  };

  const applyPlan = async () => {
    if (!plan.length || applied || busy) return;
    setBusy(true); setError(null);
    try {
      for (const action of plan) {
        switch (action.type) {
          case "set_scene": onSelectScene(action.sceneId); break;
          case "set_scene_options": await onUpdateSceneOptions({ ...(typeof action.intensity === "number" ? { intensity: Math.max(0, Math.min(1, action.intensity)) } : {}), ...(typeof action.speed === "number" ? { speed: Math.max(0.25, Math.min(2, action.speed)) } : {}) }); break;
          case "set_wallpaper": await onToggleWallpaper(action.enabled); break;
          case "set_theme": await onSelectTheme(action.themeId); break;
          case "set_mode": await onSelectMode(action.modeId); break;
          case "media": await onControlMedia(action.action); break;
          case "update_settings": await onUpdateSettings(action.patch); break;
        }
      }
      setApplied(true);
      setResponse((current) => current + "\n\nDone — I sent those changes to Atmos.");
      setChatHistory((current) => current.map((message, index) =>
        index === current.length - 1 && message.role === "assistant"
          ? { ...message, content: `${message.content}\n\nDone — I sent those changes to Atmos.` }
          : message,
      ));
    } catch (e) {
      setError(e instanceof Error ? e.message : "One of the requested Atmos changes failed.");
    } finally { setBusy(false); }
  };

  const clearMemory = () => {
    setChatHistory([]);
    setResponse("Conversation memory cleared on this device.");
    setPlan([]);
    setApplied(false);
    setError(null);
  };

  const actionLabel = (action: Action) => {
    switch (action.type) {
      case "set_scene": return `Switch atmosphere to ${action.sceneId}`;
      case "set_scene_options": return `Adjust atmosphere · ${action.intensity !== undefined ? `intensity ${Math.round(action.intensity * 100)}% ` : ""}${action.speed !== undefined ? `speed ${action.speed}×` : ""}`;
      case "set_wallpaper": return `${action.enabled ? "Enable" : "Disable"} desktop wallpaper`;
      case "set_theme": return `Apply theme ${snapshot.themes.find(t=>t.theme.id===action.themeId)?.theme.name ?? action.themeId}`;
      case "set_mode": return `Switch to ${action.modeId} mode`;
      case "media": return `Media: ${action.action}`;
      case "update_settings": return `Update visual settings: ${Object.keys(action.patch).join(", ")}`;
    }
  };

  return <section className="relative flex min-h-full flex-col items-center justify-center overflow-y-auto px-4 py-8 text-center">
    <div aria-hidden="true" className="pointer-events-none absolute inset-0"><div className="absolute left-1/2 top-[35%] h-[min(74vw,620px)] w-[min(74vw,620px)] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(40,95,255,.10),rgba(125,55,255,.07)_48%,transparent_72%)] blur-3xl"/></div>
    <div className="relative z-10 flex w-full max-w-3xl flex-col items-center">
      <motion.div aria-label={`Atmos AI ${status}`} className={`atmos-ai-orb atmos-ai-orb--${status} relative mb-8 aspect-square w-[min(44vw,280px)] rounded-full`} animate={reducedMotion ? undefined : { scale: busy ? [1,1.025,1] : [1,1.008,1] }} transition={reducedMotion ? undefined : { duration: busy ? 1.1 : 5, repeat: Infinity, ease: "easeInOut" }}>
        <div className="atmos-ai-orb__core absolute inset-[8%] rounded-full"/><div className="atmos-ai-orb__ring absolute inset-0 rounded-full"/><div className="atmos-ai-orb__halo absolute -inset-[4%] rounded-full"/>
      </motion.div>
      <div className="mb-5 space-y-2"><div className="flex items-center justify-center gap-2 text-[11px] font-semibold uppercase tracking-[.28em] text-violet-200/75"><Sparkles className="h-3.5 w-3.5"/>Atmos Intelligence <span className={`ml-1 inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[9px] tracking-normal ${status==="ready"?"border-emerald-400/20 text-emerald-300":"border-white/10 text-white/45"}`}>{status==="ready"?<Wifi className="h-3 w-3"/>:<WifiOff className="h-3 w-3"/>}{modelInstalled?"LOCAL MODEL":"SETUP REQUIRED"}</span></div><h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">Shape your atmosphere.</h1><p className="text-sm text-white/45">A local creative assistant for your desktop experience.</p></div>
      <div className="mb-4 flex w-full max-w-xl items-center gap-2 rounded-xl border border-white/10 bg-white/[.035] px-3 py-2 text-left text-xs text-white/55"><Monitor className="h-4 w-4 shrink-0 text-violet-300"/><span className="min-w-0 flex-1 truncate">Now: {sceneNames} · Wallpaper {snapshot.settings.desktopWallpaperEnabled?"on":"off"}</span><button type="button" onClick={()=>void checkOllama()} className="shrink-0 text-violet-200 hover:text-white">Refresh status</button></div>
      <div className="mb-4 flex w-full max-w-xl items-center gap-2"><label className="text-xs text-white/45" htmlFor="atmos-ai-model">Model</label><input id="atmos-ai-model" value={model} readOnly disabled className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/25 px-3 py-2 text-xs text-white outline-none focus:border-violet-400/50"/><span className="text-[10px] text-white/30">Managed locally</span></div>
      {(!modelInstalled || status==="installing" || status==="downloading") && <div className="mb-5 w-full max-w-xl rounded-2xl border border-violet-300/20 bg-violet-400/[.06] p-4 text-left"><div className="mb-2 flex items-center justify-between text-xs text-white/75"><span>{setupLabel}</span><span>{setupProgress === null ? (status === "installing" || status === "downloading" ? "Working…" : "Not started") : `${setupProgress}%`}</span></div><div className="h-1.5 overflow-hidden rounded-full bg-white/10"><div className={`h-full rounded-full bg-violet-300 transition-all ${setupProgress === null ? "w-1/3 animate-pulse" : ""}`} style={setupProgress === null ? undefined : {width:`${setupProgress}%`}}/></div><button type="button" disabled={busy} onClick={()=>void initializeAI()} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-black transition hover:bg-violet-100 disabled:opacity-40">{busy?<LoaderCircle className="h-4 w-4 animate-spin"/>:<Sparkles className="h-4 w-4"/>}{status==="installing"?"Installing runtime…":status==="downloading"?"Downloading model…":modelInstalled?"Repair / start local AI":"Initialize Atmos AI"}</button><p className="mt-2 text-[10px] text-white/40">One-time download. Model files are stored locally and can take several gigabytes.</p></div>}
      <div className="mb-3 flex w-full max-w-xl items-center justify-between text-left"><span className="text-[10px] font-semibold uppercase tracking-[.18em] text-white/35">Conversation · stored on this device</span><button type="button" onClick={clearMemory} disabled={chatHistory.length === 0} className="inline-flex items-center gap-1.5 text-[10px] text-white/40 transition hover:text-white disabled:cursor-not-allowed disabled:opacity-20"><Trash2 className="h-3 w-3"/>Clear memory</button></div>
      <div className="mb-5 flex w-full max-w-xl flex-col gap-3 rounded-2xl border border-white/10 bg-white/[.035] p-4 text-left backdrop-blur-xl">
        {chatHistory.length === 0 ? (
          <p className="text-sm leading-relaxed text-white/70">{response}</p>
        ) : chatHistory.slice(-12).map((message, index) => (
          <div key={`${index}-${message.role}`} className={message.role === "user" ? "ml-8 rounded-xl bg-white/[.075] px-3.5 py-3 text-sm leading-relaxed text-white" : "mr-5 rounded-xl border border-violet-300/10 bg-violet-400/[.045] px-3.5 py-3 text-sm leading-relaxed text-white/75"}>
            <p className="mb-1 text-[9px] font-semibold uppercase tracking-[.16em] text-white/35">{message.role === "user" ? "You" : "Atmos"}</p>
            <p className="whitespace-pre-wrap">{message.content}</p>
          </div>
        ))}
      </div>
      {plan.length>0 && <div className="mb-5 w-full max-w-xl rounded-2xl border border-violet-300/20 bg-violet-400/[.06] p-4 text-left"><div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-violet-200"><WandSparkles className="h-4 w-4"/>Proposed Atmos changes</div><ul className="space-y-2">{plan.map((action,i)=><li key={i} className="flex items-center gap-2 text-sm text-white/75"><Check className="h-4 w-4 text-violet-300"/>{actionLabel(action)}</li>)}</ul><button type="button" disabled={busy||applied} onClick={()=>void applyPlan()} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-black transition hover:bg-violet-100 disabled:opacity-40">{busy?<LoaderCircle className="h-4 w-4 animate-spin"/>:applied?<Check className="h-4 w-4"/>:<WandSparkles className="h-4 w-4"/>}{applied?"Changes applied": "Apply changes to Atmos"}</button></div>}
      {error&&<div role="alert" className="mb-4 w-full max-w-xl rounded-xl border border-amber-400/20 bg-amber-400/[.06] p-3 text-left text-xs text-amber-100/80">{error}</div>}
      <form className="flex w-full max-w-xl items-center gap-2 rounded-full border border-white/10 bg-[#111116]/85 p-2 pl-5 shadow-[0_12px_50px_rgba(0,0,0,.35)] backdrop-blur-2xl" onSubmit={e=>{e.preventDefault();void ask();}}>
        <input value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder="Make my desktop feel like a midnight aurora..." aria-label="Ask Atmos AI" className="min-w-0 flex-1 bg-transparent py-2 text-sm text-white outline-none placeholder:text-white/35"/>
        <button type="button" aria-label="Voice input coming soon" title="Voice input is coming in a later update" disabled className="flex h-9 w-9 cursor-not-allowed items-center justify-center rounded-full text-white/25"><Mic className="h-4 w-4"/></button>
        <button type="submit" aria-label="Send prompt" disabled={!prompt.trim()||busy} className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-black transition disabled:cursor-not-allowed disabled:opacity-30">{busy?<LoaderCircle className="h-4 w-4 animate-spin"/>:<ArrowUp className="h-4 w-4"/>}</button>
      </form>
      <p className="mt-3 text-[10px] text-white/30">Your prompts stay on this PC and are processed by the Atmos-managed local model. Actions require your approval.</p>
    </div>
  </section>;
}
