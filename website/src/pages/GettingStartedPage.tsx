import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { ArrowLeft, ArrowRight, Check, CircleHelp, Download, Headphones, Monitor, Music2, Palette, Settings2, Sparkles, WandSparkles, type LucideIcon } from "lucide-react";
import type { WebsiteRoute } from "@/pages/HomePage";

interface GuideStep {
  id: string; eyebrow: string; title: string; summary: string; detail: string[];
  image?: string; icon: LucideIcon; optional?: boolean;
}
const STEPS: GuideStep[] = [
  { id: "install", eyebrow: "01 / GET STARTED", title: "Bring Atmos to Windows.", summary: "Download the current Windows installer and complete setup.", detail: ["Open the Download page and choose the published stable installer.", "Run Atmos-Setup.exe and follow the Windows installation prompts.", "When setup finishes, launch Atmos from the Start menu or desktop shortcut if you created one."], image: "/screenshots/home.png", icon: Download },
  { id: "home", eyebrow: "02 / ORIENTATION", title: "Find your way around.", summary: "The Home Dashboard brings your main Atmos controls together.", detail: ["Use the dashboard to find scene quick-switching, personal modes and active media controls.", "Explore the navigation before changing multiple settings.", "Your settings and widget layouts are stored locally on your Windows device."], image: "/screenshots/home.png", icon: Monitor },
  { id: "scenes", eyebrow: "03 / DREAMSCAPES", title: "Set the atmosphere.", summary: "Explore the available scenes and choose the visual environment you want.", detail: ["Open the scene controls from the Atmos dashboard.", "Try the available scenes and adjust the controls exposed by the selected scene.", "Use the quality and performance settings that suit your device."], image: "/screenshots/atmosphere.png", icon: WandSparkles },
  { id: "music", eyebrow: "04 / MUSIC", title: "Let sound shape the visuals.", summary: "Explore Atmos audio-reactive visual experiences.", detail: ["Open the Pulse section and review its audio capture controls.", "WASAPI loopback audio capture is opt-in. Enable it only when you want audio-reactive behaviour.", "Atmos processes frequency bands locally; it does not record or transmit your audio."], image: "/screenshots/pulse.png", icon: Headphones },
  { id: "lyrics", eyebrow: "05 / LYRICS", title: "Put every line in motion.", summary: "Explore synced lyrics, timing and motion presets.", detail: ["Open the Lyrics experience and choose an available visual preset.", "Online lyrics lookup through LRCLIB is opt-in and is disabled until enabled in Lyrics or Settings.", "Use the timing offset controls when lyrics need calibration."], image: "/screenshots/lyrics.png", icon: Music2 },
  { id: "widgets", eyebrow: "06 / WIDGETS", title: "Make space for the details.", summary: "Arrange the desktop widgets that make your setup feel personal.", detail: ["Explore the available clock, focus timer, now-playing, artwork and waveform widgets.", "Adjust the layout and presentation using the controls available in the application.", "Widget layouts are saved locally."], image: "/screenshots/widgets.png", icon: Palette },
  { id: "settings", eyebrow: "07 / PERSONALIZE", title: "Tune the experience.", summary: "Make Atmos feel right for your device and workflow.", detail: ["Review quality profiles, global shortcuts and Windows startup settings.", "Ctrl + Alt + O toggles the Atmos Orb; Ctrl + Alt + W toggles the Home Display Wallpaper.", "Ctrl + Alt + L opens the Live Lock Screen Stage. Ctrl + K opens the Command Palette inside Atmos."], image: "/screenshots/settings.png", icon: Settings2 },
  { id: "peach", eyebrow: "08 / OPTIONAL", title: "Explore Atmos Peach.", summary: "Unlock the elevated edition if you have purchased an Atmos Peach licence.", detail: ["Atmos Peach is optional. The core Atmos Free experience does not require a licence key.", "If you own Peach, open Settings → License in Atmos, paste the key delivered after purchase and select Activate.", "You can manage device activations from the website's Manage License page."], image: "/screenshots/studio.png", icon: Sparkles, optional: true },
];
const STORAGE_KEY = "atmos-getting-started-progress";
const COMPLETED_KEY = `${STORAGE_KEY}:completed`;

function readCompleted(): string[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(COMPLETED_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && STEPS.some((step) => step.id === item)) : [];
  } catch { return []; }
}

export function GettingStartedPage({ onNavigate }: { onNavigate: (route: WebsiteRoute) => void }) {
  const [activeIndex, setActiveIndex] = useState(() => {
    try { const saved = Number(window.localStorage.getItem(STORAGE_KEY) ?? "0"); return Number.isInteger(saved) && saved >= 0 && saved < STEPS.length ? saved : 0; }
    catch { return 0; }
  });
  const [completed, setCompleted] = useState<string[]>(readCompleted);
  const active = STEPS[activeIndex];
  const Icon = active.icon;
  const progress = Math.round((completed.length / STEPS.length) * 100);
  useEffect(() => { try { window.localStorage.setItem(STORAGE_KEY, String(activeIndex)); } catch { /* storage may be unavailable */ } }, [activeIndex]);
  useEffect(() => { try { window.localStorage.setItem(COMPLETED_KEY, JSON.stringify(completed)); } catch { /* storage may be unavailable */ } }, [completed]);
  const markComplete = () => { setCompleted((items) => items.includes(active.id) ? items : [...items, active.id]); if (activeIndex < STEPS.length - 1) setActiveIndex((index) => index + 1); };
  const restartGuide = () => { setActiveIndex(0); setCompleted([]); };

  return (
    <div className="space-y-12 pb-16">
      <section className="relative overflow-hidden border-b border-white/10 pb-10 pt-8 sm:pb-14 sm:pt-12">
        <div className="pointer-events-none absolute -right-20 -top-16 h-72 w-72 rounded-full bg-[#7C5CFF]/15 blur-3xl" />
        <div className="relative"><p className="text-[10px] font-semibold tracking-[0.22em] text-[#B8A9FF]">ATMOS / FIELD GUIDE</p><h1 className="mt-5 max-w-3xl text-5xl font-medium leading-[1.02] tracking-[-0.06em] text-white sm:text-7xl">Your first steps<br /><em className="font-normal text-[#B8A9FF]">into Atmos.</em></h1><p className="mt-6 max-w-xl text-sm leading-7 text-white/55 sm:text-base">A guided introduction to the desktop experience. Move through each chapter at your own pace.</p>
          <div className="mt-8 max-w-xl"><div className="mb-2 flex items-center justify-between text-[10px] font-semibold tracking-[0.14em] text-white/45"><span>YOUR GUIDE PROGRESS</span><span>{completed.length} / {STEPS.length} CHAPTERS · {progress}%</span></div><div className="h-1 overflow-hidden rounded-full bg-white/10"><motion.div className="h-full rounded-full bg-[#B8A9FF]" animate={{ width: `${progress}%` }} transition={{ duration: 0.35 }} /></div>{progress === 100 && <button type="button" onClick={restartGuide} className="mt-3 text-[10px] font-semibold tracking-[0.12em] text-[#CFC2FF] hover:text-white">RESTART FIELD GUIDE ↗</button>}</div>
        </div>
      </section>
      <section className="grid gap-8 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="space-y-2" aria-label="Tutorial chapters"><p className="mb-4 text-[9px] font-semibold tracking-[0.2em] text-white/35">CHAPTERS</p>
          {STEPS.map((step, index) => { const StepIcon = step.icon; const isActive = activeIndex === index; const isComplete = completed.includes(step.id); return <button key={step.id} type="button" onClick={() => setActiveIndex(index)} aria-current={isActive ? "step" : undefined} className={`flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B8A9FF] ${isActive ? "border-[#B8A9FF]/35 bg-[#B8A9FF]/10 text-white" : "border-transparent text-white/50 hover:border-white/10 hover:bg-white/[0.03] hover:text-white"}`}>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.06]">{isComplete ? <Check size={15} className="text-[#B8A9FF]" /> : <StepIcon size={15} />}</span><span className="min-w-0 flex-1"><span className="block text-xs font-medium">{step.title}</span><span className="mt-1 block text-[9px] tracking-[0.12em] text-white/30">{step.eyebrow}</span></span>
          </button>; })}
        </aside>
        <motion.article key={active.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }} className="min-w-0">
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#101015]">
            <div className="relative aspect-[16/8] overflow-hidden bg-[#08080C]"><img src={active.image} alt={`Atmos interface preview for ${active.title}`} loading="lazy" decoding="async" className="h-full w-full object-cover" /><div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" /><span className="absolute bottom-4 left-5 rounded-full border border-white/15 bg-black/35 px-3 py-1.5 text-[9px] font-semibold tracking-[0.16em] text-white/70 backdrop-blur-md">{active.eyebrow}</span></div>
            <div className="p-5 sm:p-8"><div className="flex items-start justify-between gap-4"><div>{active.optional && <span className="mb-3 inline-flex rounded-full border border-[#B8A9FF]/25 px-2.5 py-1 text-[9px] font-semibold tracking-[0.12em] text-[#B8A9FF]">OPTIONAL CHAPTER</span>}<h2 className="text-2xl font-medium tracking-[-0.04em] text-white sm:text-3xl">{active.title}</h2><p className="mt-2 text-sm leading-6 text-white/50">{active.summary}</p></div><Icon className="mt-1 hidden shrink-0 text-[#B8A9FF] sm:block" size={22} /></div>
              <ol className="mt-7 space-y-4">{active.detail.map((detail, index) => <li key={detail} className="flex gap-3 text-sm leading-6 text-white/70"><span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/10 text-[10px] text-[#B8A9FF]">{index + 1}</span><span>{detail}</span></li>)}</ol>
              <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5"><button type="button" onClick={() => setActiveIndex((index) => Math.max(0, index - 1))} disabled={activeIndex === 0} className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-xs text-white/65 transition hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-30"><ArrowLeft size={14} /> Previous</button>
                <div className="flex flex-wrap items-center gap-2">
                  {activeIndex === 0 && <button type="button" onClick={() => onNavigate("download")} className="inline-flex items-center gap-2 rounded-xl border border-[#B8A9FF]/25 px-4 py-2.5 text-xs text-[#D8CCFF] hover:bg-[#B8A9FF]/10">Download Atmos <ArrowRight size={14} /></button>}
                  <button type="button" onClick={markComplete} className="inline-flex items-center gap-2 rounded-xl bg-[#7C5CFF] px-4 py-2.5 text-xs font-semibold text-white transition hover:brightness-110">{completed.includes(active.id) ? (activeIndex === STEPS.length - 1 ? "Guide complete" : "Continue") : (activeIndex === STEPS.length - 1 ? "Finish guide" : "Mark chapter complete")} <ArrowRight size={14} /></button>
                </div>
              </div>
            </div>
          </div>
          <p className="mt-4 flex items-center gap-2 text-[10px] leading-5 text-white/35"><CircleHelp size={13} /> Some controls may vary by Atmos version. Follow the options shown in your installed build.</p>
        </motion.article>
      </section>
    </div>
  );
}
