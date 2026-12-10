import { useEffect, useMemo, useState } from "react";
import { ArrowUp, Check, LoaderCircle, Mic, Monitor, Sparkles, WandSparkles, Wifi, WifiOff } from "lucide-react";
import { motion } from "motion/react";
import type { AppSnapshot, MediaCommandAction, PersonalModeId, SceneId } from "@/types/contracts";

type Action =
  | { type: "set_scene"; sceneId: SceneId }
  | { type: "set_scene_options"; intensity?: number; speed?: number }
  | { type: "set_wallpaper"; enabled: boolean }
  | { type: "set_theme"; themeId: string }
  | { type: "set_mode"; modeId: PersonalModeId }
  | { type: "media"; action: MediaCommandAction }
  | { type: "update_settings"; patch: { reducedMotion?: boolean; qualityProfile?: "auto" | "power-saver" | "balanced" | "high-performance"; wallpaperDepthEnabled?: boolean; wallpaperAuraEnabled?: boolean; wallpaperCinematicEnabled?: boolean; wallpaperParticlesEnabled?: boolean; wallpaperParallaxIntensity?: number; screenEdgeLight?: "off" | "steady" | "beat-orbit"; wallpaperCoverStyle?: "none" | "default-cover" | "moving-cover" | "flow-cover" | "animated-cover" | "retro" | "oil-paint" | "motion-video" | "crumpled-paper" } };

interface AIResult { message: string; actions: Action[] }
interface Props {
  reducedMotion: boolean;
  snapshot: AppSnapshot;
  onSelectScene: (id: SceneId) => void;
  onUpdateSceneOptions: (patch: { intensity?: number; speed?: number; albumArtTint?: boolean }) => Promise<void>;
  onToggleWallpaper: (enabled?: boolean) => Promise<void>;
  onSelectTheme: (id: string) => Promise<void>;
  onSelectMode: (id: PersonalModeId) => Promise<void>;
  onControlMedia: (action: MediaCommandAction) => Promise<void>;
  onUpdateSettings: (patch: Partial<AppSnapshot["settings"]>) => Promise<void>;
}

const OLLAMA_URL = "http://127.0.0.1:11434";
const DEFAULT_MODEL = "qwen2.5:3b";
const ACTIONS_HELP = [
  "set_scene(sceneId: drift|aurora|still|pulse|focus|notorious)",
  "set_scene_options(intensity: 0..1, speed: 0.25..2)",
  "set_wallpaper(enabled: boolean)",
  "set_theme(themeId: one of the provided themes)",
  "set_mode(modeId: listening|studying|gaming|working|personal)",
  "media(action: play|pause|next|previous)",
  "update_settings(patch: supported wallpaper and quality settings only)",
].join("\n");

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
        for (const key of ["wallpaperDepthEnabled","wallpaperAuraEnabled","wallpaperCinematicEnabled","wallpaperParticlesEnabled"] as const) if (typeof source[key] === "boolean") patch[key]=source[key] as boolean;
        if (typeof source.wallpaperParallaxIntensity === "number" && Number.isFinite(source.wallpaperParallaxIntensity)) patch.wallpaperParallaxIntensity=Math.max(0,Math.min(1,source.wallpaperParallaxIntensity));
        if (["off","steady","beat-orbit"].includes(String(source.screenEdgeLight))) patch.screenEdgeLight=source.screenEdgeLight as "off"|"steady"|"beat-orbit";
        if (["none","default-cover","moving-cover","flow-cover","animated-cover","retro","oil-paint","motion-video","crumpled-paper"].includes(String(source.wallpaperCoverStyle))) patch.wallpaperCoverStyle=source.wallpaperCoverStyle as NonNullable<AppSnapshot["settings"]["wallpaperCoverStyle"]>;
        if (Object.keys(patch).length) valid.push({type:"update_settings",patch});
        break;
      }
    }
  }
  return { message: parsed.message.slice(0, 1800), actions: valid };
}

export function AtmosAIPage({ reducedMotion, snapshot, onSelectScene, onUpdateSceneOptions, onToggleWallpaper, onSelectTheme, onSelectMode, onControlMedia, onUpdateSettings }: Props) {
  const [prompt, setPrompt] = useState("");
  const [model, setModel] = useState(DEFAULT_MODEL);
  const [status, setStatus] = useState<"checking" | "offline" | "ready" | "thinking">("checking");
  const [response, setResponse] = useState("I can shape your Atmos scenes, wallpaper, visual settings, themes and music controls. Tell me the mood or the change you want.");
  const [plan, setPlan] = useState<Action[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [applied, setApplied] = useState(false);


  const sceneNames = useMemo(() => snapshot.scene.activeSceneId, [snapshot.scene.activeSceneId]);
  const checkOllama = async () => {
    setStatus("checking"); setError(null);
    try {
      const res = await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(3500) });
      if (!res.ok) throw new Error("Ollama did not respond.");
      const data = await res.json() as { models?: Array<{ name: string }> };
      const models = data.models ?? [];
      setStatus("ready");
      if (!models.some((item) => item.name === model || item.name.startsWith(model + ":"))) {
        setError(`Ollama is running, but ${model} is not installed. Run: ollama pull ${model}`);
      }
    } catch {
      setStatus("offline");
      setError("Ollama is not reachable at 127.0.0.1:11434. Start Ollama, then check the connection again.");
    }
  };

  useEffect(() => {
    let active = true;
    setStatus("checking");
    fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(3500) })
      .then(async (res) => {
        if (!res.ok) throw new Error("Ollama unavailable");
        const data = await res.json() as { models?: Array<{ name: string }> };
        if (!active) return;
        setStatus("ready");
        if (!(data.models ?? []).some((item) => item.name === model || item.name.startsWith(model + ":"))) {
          setError(`Ollama is running, but ${model} is not installed. Run: ollama pull ${model}`);
        } else setError(null);
      })
      .catch(() => {
        if (!active) return;
        setStatus("offline");
        setError("Ollama is not reachable at 127.0.0.1:11434. Start Ollama, then check the connection again.");
      });
    return () => { active = false; };
  }, [model]);

  const ask = async () => {
    const question = prompt.trim();
    if (!question || busy) return;
    setBusy(true); setStatus("thinking"); setError(null); setPlan([]); setApplied(false);
    try {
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
            { role: "user", content: question }
          ],
          options: { temperature: 0.35, num_ctx: 4096 }
        })
      });
      if (!res.ok) throw new Error(`Ollama returned HTTP ${res.status}. Check that the selected model is installed.`);
      const data = await res.json() as { message?: { content?: string }; error?: string };
      if (data.error) throw new Error(data.error);
      const result = parsePlan(data.message?.content ?? "", snapshot);
      setResponse(result.message); setPlan(result.actions); setPrompt(""); setStatus("ready");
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
    } catch (e) {
      setError(e instanceof Error ? e.message : "One of the requested Atmos changes failed.");
    } finally { setBusy(false); }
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
      <div className="mb-5 space-y-2"><div className="flex items-center justify-center gap-2 text-[11px] font-semibold uppercase tracking-[.28em] text-violet-200/75"><Sparkles className="h-3.5 w-3.5"/>Atmos Intelligence <span className={`ml-1 inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[9px] tracking-normal ${status==="ready"?"border-emerald-400/20 text-emerald-300":"border-white/10 text-white/45"}`}>{status==="ready"?<Wifi className="h-3 w-3"/>:<WifiOff className="h-3 w-3"/>}{status==="ready"?"LOCAL MODEL":"LOCAL AI"}</span></div><h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">Shape your atmosphere.</h1><p className="text-sm text-white/45">A local creative assistant for your desktop experience.</p></div>
      <div className="mb-4 flex w-full max-w-xl items-center gap-2 rounded-xl border border-white/10 bg-white/[.035] px-3 py-2 text-left text-xs text-white/55"><Monitor className="h-4 w-4 shrink-0 text-violet-300"/><span className="min-w-0 flex-1 truncate">Now: {sceneNames} · Wallpaper {snapshot.settings.desktopWallpaperEnabled?"on":"off"}</span><button type="button" onClick={checkOllama} className="shrink-0 text-violet-200 hover:text-white">Check Ollama</button></div>
      <div className="mb-4 flex w-full max-w-xl items-center gap-2"><label className="text-xs text-white/45" htmlFor="atmos-ai-model">Model</label><input id="atmos-ai-model" value={model} onChange={e=>setModel(e.target.value.trim())} className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/25 px-3 py-2 text-xs text-white outline-none focus:border-violet-400/50"/><span className="text-[10px] text-white/30">Ollama · local</span></div>
      <div className="mb-5 w-full max-w-xl rounded-2xl border border-white/10 bg-white/[.045] p-4 text-left text-sm leading-relaxed text-white/75 backdrop-blur-xl whitespace-pre-wrap">{response}</div>
      {plan.length>0 && <div className="mb-5 w-full max-w-xl rounded-2xl border border-violet-300/20 bg-violet-400/[.06] p-4 text-left"><div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-violet-200"><WandSparkles className="h-4 w-4"/>Proposed Atmos changes</div><ul className="space-y-2">{plan.map((action,i)=><li key={i} className="flex items-center gap-2 text-sm text-white/75"><Check className="h-4 w-4 text-violet-300"/>{actionLabel(action)}</li>)}</ul><button type="button" disabled={busy||applied} onClick={()=>void applyPlan()} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-black transition hover:bg-violet-100 disabled:opacity-40">{busy?<LoaderCircle className="h-4 w-4 animate-spin"/>:applied?<Check className="h-4 w-4"/>:<WandSparkles className="h-4 w-4"/>}{applied?"Changes applied": "Apply changes to Atmos"}</button></div>}
      {error&&<div role="alert" className="mb-4 w-full max-w-xl rounded-xl border border-amber-400/20 bg-amber-400/[.06] p-3 text-left text-xs text-amber-100/80">{error}</div>}
      <form className="flex w-full max-w-xl items-center gap-2 rounded-full border border-white/10 bg-[#111116]/85 p-2 pl-5 shadow-[0_12px_50px_rgba(0,0,0,.35)] backdrop-blur-2xl" onSubmit={e=>{e.preventDefault();void ask();}}>
        <input value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder="Make my desktop feel like a midnight aurora..." aria-label="Ask Atmos AI" className="min-w-0 flex-1 bg-transparent py-2 text-sm text-white outline-none placeholder:text-white/35"/>
        <button type="button" aria-label="Voice input coming soon" title="Voice input is coming in a later update" disabled className="flex h-9 w-9 cursor-not-allowed items-center justify-center rounded-full text-white/25"><Mic className="h-4 w-4"/></button>
        <button type="submit" aria-label="Send prompt" disabled={!prompt.trim()||busy} className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-black transition disabled:cursor-not-allowed disabled:opacity-30">{busy?<LoaderCircle className="h-4 w-4 animate-spin"/>:<ArrowUp className="h-4 w-4"/>}</button>
      </form>
      <p className="mt-3 text-[10px] text-white/30">Your prompts go to the Ollama service running on this PC. Actions are shown for approval before Atmos changes.</p>
    </div>
  </section>;
}
