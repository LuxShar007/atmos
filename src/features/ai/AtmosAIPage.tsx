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
  const discardRecordingRef = useRef(false);
  const messagesRef = useRef<HTMLDivElement | null>(null);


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
        const lines = buffer.split("\n");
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
      discardRecordingRef.current = false;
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
        const discard = discardRecordingRef.current;
        discardRecordingRef.current = false;
        if (!discard && audio.size > 0) void transcribeVoice(audio);
        else if (!discard) setVoiceNotice("No audio was captured. Try again.");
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
      if (e instanceof DOMException && e.name === "NotAllowedError") {
        setVoiceNotice("Microphone access was blocked. Allow microphone access for Atmos in Windows privacy settings, then try again.");
      } else if (e instanceof DOMException && e.name === "NotFoundError") {
        setVoiceNotice("No microphone was found. Connect a microphone and try again.");
      } else {
        setVoiceNotice(e instanceof Error ? e.message : "Microphone access was not granted.");
      }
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

  useEffect(() => {
    if (active) return;
    if (voiceTimerRef.current !== null) {
      window.clearTimeout(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    if (recorderRef.current?.state === "recording") {
      discardRecordingRef.current = true;
      recorderRef.current.stop();
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }, [active]);

  useEffect(() => () => {
    if (voiceTimerRef.current !== null) window.clearTimeout(voiceTimerRef.current);
    if (recorderRef.current?.state === "recording") {
      discardRecordingRef.current = true;
      recorderRef.current.stop();
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }, []);

  useEffect(() => {
    const element = messagesRef.current;
    if (!element) return;
    element.scrollTo({
      top: element.scrollHeight,
      behavior: reducedMotion ? "auto" : "smooth",
    });
  }, [chatHistory, busy, plan.length, reducedMotion]);

  useEffect(() => {
    const syncConversation = (event: StorageEvent) => {
      if (event.key === CHAT_STORAGE_KEY) setChatHistory(readChatHistory());
    };
    window.addEventListener("storage", syncConversation);
    return () => window.removeEventListener("storage", syncConversation);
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
    if (!question || busy || voiceDownloading) return;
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
      if (voiceReplies) speakReply(result.message);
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

  const statusText =
    status === "thinking" ? "Thinking"
      : status === "installing" ? "Preparing runtime"
      : status === "downloading" ? "Installing model"
      : status === "checking" ? "Checking local engine"
      : modelInstalled ? "Local engine ready" : "Local engine not set up";
  const visibleMessages = chatHistory.slice(-12);

  return (
    <section className={`${isFloating
      ? "atmos-ai-window relative flex h-screen w-screen items-center justify-center overflow-hidden p-2.5 text-white"
      : "atmos-ai-page relative flex min-h-full w-full items-center justify-center overflow-hidden p-3 text-white"
    } ${reducedMotion ? "atmos-ai-reduced-motion" : ""}`}>
      <div aria-hidden="true" className="atmos-ai-contours pointer-events-none absolute inset-0" />
      <div className={isFloating ? "atmos-ai-surface relative z-10 flex h-full w-full max-w-[560px] min-h-0 flex-col overflow-hidden rounded-[28px]" : "atmos-ai-surface relative z-10 flex min-h-[680px] w-full max-w-[820px] flex-col overflow-hidden rounded-[30px]"}>
        <header data-tauri-drag-region className="atmos-ai-header relative flex shrink-0 items-center justify-between gap-3 px-5 pb-3 pt-4 sm:px-6">
          <div data-tauri-drag-region className="flex min-w-0 items-center gap-3">
            <div className="atmos-ai-brand-ring relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full">
              <Sparkles className="h-3.5 w-3.5 text-white/90" />
            </div>
            <div className="min-w-0">
              <div data-tauri-drag-region className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/85">Atmos Intelligence</div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[9px] text-white/42">
                <span className={`h-1.5 w-1.5 rounded-full ${modelInstalled && status !== "offline" ? "bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,.75)]" : "bg-white/30"}`} />
                {statusText} · {model}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button type="button" aria-label="Refresh local AI status" title="Refresh status" onClick={() => void checkOllama()} disabled={busy || status === "checking"} className="atmos-ai-icon-button">
              {status === "offline" || !modelInstalled ? <WifiOff className="h-3.5 w-3.5" /> : <Wifi className="h-3.5 w-3.5" />}
            </button>
            <button type="button" aria-label="Clear conversation" title="Clear conversation" onClick={clearMemory} disabled={chatHistory.length === 0} className="atmos-ai-icon-button disabled:opacity-25">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            {isFloating && onClose && (
              <button type="button" aria-label="Close Atmos Intelligence" onClick={onClose} className="atmos-ai-icon-button ml-1">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </header>

        <div className="atmos-ai-ring-stage relative flex shrink-0 flex-col items-center px-5 pb-3 pt-1">
          <motion.div
            role="img"
            aria-label={recording ? "Atmos is listening" : busy ? "Atmos is thinking" : "Atmos Intelligence"}
            className={`atmos-ai-ring relative ${recording ? "atmos-ai-ring--listening" : busy ? "atmos-ai-ring--active" : ""}`}
            animate={reducedMotion ? undefined : { scale: busy || recording ? [1, 1.022, 1] : [1, 1.008, 1] }}
            transition={reducedMotion ? undefined : { duration: busy || recording ? 1.4 : 6.5, repeat: Infinity, ease: "easeInOut" }}
          >
            <div className="atmos-ai-ring-core absolute inset-[7px] rounded-full">
              <div className="atmos-ai-core-glint absolute inset-0 rounded-full" />
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                {recording ? <Mic className="h-5 w-5 text-[#d9caff]" /> : busy ? <LoaderCircle className="h-5 w-5 animate-spin text-[#d9caff]" /> : <Sparkles className="h-5 w-5 text-white/85" />}
              </div>
            </div>
          </motion.div>
          <div className="mt-3 flex min-h-4 items-center gap-2 text-[10px] text-white/48">
            <span>{recording ? "Listening to your voice" : transcribing ? "Transcribing locally" : busy ? "Working with your Atmos setup" : chatHistory.length ? "Ready when you are" : "A little more atmosphere, on request"}</span>
            {voiceReplies && <Volume2 className="h-3 w-3 text-[#c7b1ff]" />}
          </div>
        </div>

        {(!modelInstalled || status === "offline" || status === "installing" || status === "downloading") && (
          <div className="atmos-ai-inline-setup mx-4 mb-3 shrink-0 rounded-2xl px-4 py-3 sm:mx-5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[10px] font-semibold text-white/85">{status === "installing" || status === "downloading" ? setupLabel : "Set up your local assistant"}</div>
                <div className="mt-1 text-[9px] leading-relaxed text-white/42">One-time setup · runs on this PC · no cloud chat service</div>
              </div>
              <div className="shrink-0 text-[10px] tabular-nums text-white/45">{setupProgress === null ? "Working" : `${setupProgress}%`}</div>
            </div>
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/[0.08]">
              <div className={`h-full rounded-full bg-gradient-to-r from-[#a88cff] via-[#6e9cff] to-[#83d8ef] transition-[width] duration-300 ${setupProgress === null ? "w-1/3 animate-pulse" : ""}`} style={setupProgress === null ? undefined : { width: `${setupProgress}%` }} />
            </div>
            <button type="button" disabled={busy} onClick={() => void initializeAI()} className="mt-2.5 text-[10px] font-semibold text-[#d5c7ff] transition hover:text-white disabled:opacity-40">
              {busy ? "Setting up…" : "Install / start local AI"}
            </button>
          </div>
        )}

        <div className="atmos-ai-context mx-4 mb-2 flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-[9px] text-white/45 sm:mx-5">
          <Monitor className="h-3.5 w-3.5 shrink-0 text-[#b9a4ff]" />
          <span className="min-w-0 flex-1 truncate">Atmos · {sceneNames} · Wallpaper {snapshot.settings.desktopWallpaperEnabled ? "on" : "off"}</span>
          {snapshot.media.activeSession?.title && <span className="max-w-[38%] truncate text-white/60">{snapshot.media.activeSession.title}</span>}
        </div>

        <div ref={messagesRef} className="atmos-ai-messages min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-2 sm:px-5" aria-live="polite">
          {visibleMessages.length === 0 ? (
            <div className="atmos-ai-message atmos-ai-message--assistant rounded-2xl px-4 py-3 text-[12px] leading-[1.7] text-white/75">{response}</div>
          ) : visibleMessages.map((message, index) => (
            <motion.div
              key={`${index}-${message.role}-${message.content.slice(0, 20)}`}
              initial={reducedMotion ? false : { opacity: 0, y: 8, filter: "blur(4px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              transition={{ duration: reducedMotion ? 0 : 0.24 }}
              className={message.role === "user" ? "atmos-ai-message atmos-ai-message--user ml-8 rounded-2xl px-4 py-3 text-[12px] leading-[1.65] text-white/90" : "atmos-ai-message atmos-ai-message--assistant mr-5 rounded-2xl px-4 py-3 text-[12px] leading-[1.7] text-white/75"}
            >
              <div className="mb-1 text-[8px] font-semibold uppercase tracking-[0.16em] text-white/35">{message.role === "user" ? "You" : "Atmos"}</div>
              <p className="whitespace-pre-wrap">{message.content}</p>
              {message.role === "assistant" && (
                <button type="button" onClick={() => speakReply(message.content)} className="mt-2 inline-flex items-center gap-1 text-[9px] text-white/40 transition hover:text-[#d9caff]" title="Read reply aloud">
                  <Volume2 className="h-3 w-3" /> Listen
                </button>
              )}
            </motion.div>
          ))}
          {busy && status === "thinking" && (
            <div className="mr-5 flex items-center gap-2 px-2 py-2 text-[10px] text-white/42">
              <span className="flex gap-1"><i className="h-1 w-1 animate-pulse rounded-full bg-[#b9a4ff]" /><i className="h-1 w-1 animate-pulse rounded-full bg-[#b9a4ff] [animation-delay:120ms]" /><i className="h-1 w-1 animate-pulse rounded-full bg-[#b9a4ff] [animation-delay:240ms]" /></span>
              Thinking locally…
            </div>
          )}
        </div>

        {plan.length > 0 && (
          <div className="atmos-ai-plan mx-4 mb-2 shrink-0 rounded-2xl px-4 py-3 sm:mx-5">
            <div className="mb-2 flex items-center gap-2 text-[9px] font-semibold uppercase tracking-[0.14em] text-[#d5c5ff]">
              <WandSparkles className="h-3.5 w-3.5" /> Proposed changes
            </div>
            <ul className="space-y-1.5">
              {plan.map((action, index) => (
                <li key={index} className="flex items-start gap-2 text-[10px] leading-relaxed text-white/68">
                  <Check className="mt-0.5 h-3 w-3 shrink-0 text-[#c7b1ff]" />{actionLabel(action)}
                </li>
              ))}
            </ul>
            <button type="button" disabled={busy || applied} onClick={() => void applyPlan()} className="mt-3 flex h-9 w-full items-center justify-center gap-2 rounded-xl bg-white/[0.92] text-[10px] font-semibold text-[#14111b] transition hover:bg-white disabled:opacity-45">
              {busy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : applied ? <Check className="h-3.5 w-3.5" /> : <WandSparkles className="h-3.5 w-3.5" />}
              {applied ? "Changes applied" : "Review & apply changes"}
            </button>
          </div>
        )}

        {(error || voiceNotice) && (
          <div role={error ? "alert" : "status"} className="mx-4 mb-2 shrink-0 rounded-xl border border-white/[0.08] bg-black/20 px-3 py-2 text-[9px] leading-relaxed text-white/60 sm:mx-5">
            {error ?? voiceNotice}
          </div>
        )}

        {voiceSetupVisible && !voiceModelInstalled && (
          <div className="atmos-ai-voice-setup mx-4 mb-2 shrink-0 rounded-2xl px-4 py-3 sm:mx-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[10px] font-semibold text-white/85">Enable offline voice input</div>
                <p className="mt-1 text-[9px] leading-relaxed text-white/45">Optional speech model · about 1 GB · downloaded once and kept on this PC. Your recording is transcribed locally.</p>
              </div>
              <button type="button" aria-label="Dismiss voice setup" onClick={() => setVoiceSetupVisible(false)} className="text-white/35 hover:text-white"><X className="h-3.5 w-3.5" /></button>
            </div>
            {voiceDownloading && <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10"><div className={`h-full rounded-full bg-gradient-to-r from-[#b18dff] to-[#80d6ec] ${voiceProgress === null ? "w-1/3 animate-pulse" : ""}`} style={voiceProgress === null ? undefined : { width: `${voiceProgress}%` }} /></div>}
            <button type="button" disabled={voiceDownloading || !modelInstalled} onClick={() => void installVoiceModel()} className="mt-2 text-[10px] font-semibold text-[#d6c7ff] hover:text-white disabled:opacity-40">
              {voiceDownloading ? `Downloading speech model · ${voiceProgress ?? 0}%` : "Download offline voice input"}
            </button>
          </div>
        )}

        <footer className="atmos-ai-footer shrink-0 px-4 pb-4 pt-2 sm:px-5">
          <form className="atmos-ai-composer flex items-end gap-2 rounded-[20px] p-2" onSubmit={(event) => { event.preventDefault(); void ask(); }}>
            <textarea
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void ask();
                }
              }}
              rows={1}
              placeholder="Ask Atmos to shape your desktop…"
              aria-label="Ask Atmos AI"
              className="atmos-ai-textarea max-h-24 min-h-10 min-w-0 flex-1 resize-none bg-transparent px-2 py-2.5 text-[12px] leading-relaxed text-white outline-none placeholder:text-white/32"
            />
            <button type="button" aria-label={recording ? "Stop voice recording" : "Use offline voice input"} title={recording ? "Stop recording" : voiceModelInstalled ? "Offline voice input" : "Set up offline voice input"} disabled={busy || transcribing || !modelInstalled || status === "offline"} onClick={() => void toggleVoiceInput()} className={`atmos-ai-composer-button ${recording ? "atmos-ai-composer-button--recording" : ""}`}>
              {transcribing ? <LoaderCircle className="h-4 w-4 animate-spin" /> : recording ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <button type="submit" aria-label="Send prompt" disabled={!prompt.trim() || busy || voiceDownloading || !modelInstalled || status === "offline"} className="atmos-ai-send-button flex h-10 w-10 shrink-0 items-center justify-center rounded-[15px] disabled:cursor-not-allowed disabled:opacity-25">
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}
            </button>
          </form>
          <div className="mt-2 flex items-center justify-between gap-3 px-1">
            <span className="truncate text-[8px] text-white/30">{recording ? "Recording on this device · stop to transcribe" : voiceNotice ?? "Local by design · actions always need your approval"}</span>
            <button type="button" onClick={() => setVoiceReplies((value) => !value)} className={`inline-flex shrink-0 items-center gap-1 text-[8px] transition ${voiceReplies ? "text-[#d9caff]" : "text-white/35 hover:text-white/70"}`}>
              <Volume2 className="h-3 w-3" /> {voiceReplies ? "Voice replies on" : "Voice replies"}
            </button>
          </div>
        </footer>
      </div>
    </section>
  );
}
