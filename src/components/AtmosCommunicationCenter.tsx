import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Activity,
  ArrowUpRight,
  Bell,
  BookOpen,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Home,
  LayoutGrid,
  Music2,
  Palette,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import type { AppNavTab, DistributionChannel } from "@/types/contracts";

interface AtmosCommunicationCenterProps {
  distributionChannel: DistributionChannel;
  appVersion: string;
  reducedMotion: boolean;
  onNavigate: (tab: AppNavTab) => void;
}

interface InboxMessage {
  id: string;
  category: string;
  title: string;
  body: string;
}

interface GuideArticle {
  id: string;
  title: string;
  summary: string;
  tab: AppNavTab;
  steps: string[];
}

const INBOX_STORAGE_KEY = "atmos:inbox:read:v1";

// Add a new unique ID here when shipping a new release announcement.
// Read state is local to this installation; no account or telemetry is involved.
const RELEASE_ANNOUNCEMENTS: Record<string, { title: string; body: string }> = {
  "1.1.0": {
    title: "Atmos 1.1.0 is here",
    body: "This release refines the Peach motion language, smooths transitions, and adds a built-in Help & Guide with a quick tour. Open the guide any time from the header.",
  },
};

function getInboxMessages(channel: DistributionChannel, appVersion: string): InboxMessage[] {
  const release = RELEASE_ANNOUNCEMENTS[appVersion] ?? {
    title: `Atmos ${appVersion} is ready`,
    body: "You're running the latest installed Atmos version. Release announcements are bundled with app updates. Open Help & Guide for feature instructions.",
  };

  return [
    {
      id: "welcome-v1",
      category: "WELCOME",
      title: "Welcome to Atmos",
      body: "Your desktop experience starts here. Explore Atmosphere, Pulse, Lyrics, Widgets and Studio. Open Help & Guide for a quick walkthrough.",
    },
    {
      id: `release-${appVersion}`,
      category: "WHAT'S NEW",
      title: release.title,
      body: release.body,
    },
    {
      id: channel === "msix" ? "updates-store-v1" : "updates-direct-v1",
      category: "UPDATES",
      title: channel === "msix" ? "Updates are handled by Microsoft Store" : "Keep Atmos up to date",
      body:
        channel === "msix"
          ? "Microsoft Store delivers Atmos updates automatically. To check manually, open Microsoft Store, go to Library, then select Get updates. Atmos will not run its separate updater in this edition."
          : "Atmos checks for signed updates. You can also open Settings, find Software Updates, and select Check for Updates.",
    },
    {
      id: "peach-license-v1",
      category: "ATMOS PEACH",
      title: "Unlock more with Atmos Peach",
      body: "Atmos is free to use. Peach features are unlocked with a valid license purchased from the official A5mos Studio website. Activate your key in Settings.",
    },
  ];
}

const GUIDE_ARTICLES: GuideArticle[] = [
  {
    id: "getting-started",
    title: "Getting started",
    summary: "A quick orientation to the Atmos workspace.",
    tab: "home",
    steps: [
      "Start on Home to see your current scene, media and quick controls.",
      "Choose a scene or personal mode to set the overall feel.",
      "Use the sidebar shortcuts to show or hide Home Display and the Atmos Orb.",
    ],
  },
  {
    id: "atmosphere",
    title: "Atmosphere",
    summary: "Choose a scene and tune its movement.",
    tab: "atmosphere",
    steps: [
      "Open Atmosphere to explore the built-in scenes.",
      "Select a scene, then adjust its intensity and speed to suit your desktop.",
      "Use Reduced Motion and the quality profile in Settings when you prefer a calmer or lighter experience.",
    ],
  },
  {
    id: "pulse",
    title: "Pulse",
    summary: "Visualise the sound currently playing on Windows.",
    tab: "pulse",
    steps: [
      "Open Pulse and enable it when you want audio-reactive visuals.",
      "Choose the available audio device and tune sensitivity or animation intensity.",
      "Pulse analyses system output audio locally while enabled. Atmos does not record or upload raw audio.",
    ],
  },
  {
    id: "lyrics",
    title: "Lyrics",
    summary: "Follow playback with synced lyrics.",
    tab: "lyrics",
    steps: [
      "Start playback in a Windows media app that exposes a media session.",
      "Open Lyrics to view or work with synced lyrics for the active track.",
      "Local lyric files are supported. Online LRCLIB lookup is optional and can be controlled in Settings.",
    ],
  },
  {
    id: "widgets",
    title: "Widgets",
    summary: "Arrange useful information on your desktop.",
    tab: "widgets",
    steps: [
      "Open Widgets to configure the widgets available in your edition.",
      "Arrange and resize widgets to create a layout that suits your screen.",
      "Use the widget style controls to tune the appearance.",
    ],
  },
  {
    id: "desktop",
    title: "Desktop experience",
    summary: "Choose how Atmos appears on your Windows desktop.",
    tab: "home",
    steps: [
      "Use the Wall and Desktop selectors in the sidebar to change the desktop experience mode.",
      "Use Home Display to show or hide the Atmos wallpaper surface.",
      "Use Atmos Orb to show or hide the compact companion controls.",
    ],
  },
  {
    id: "studio",
    title: "Studio and themes",
    summary: "Personalise the visual language of Atmos.",
    tab: "studio",
    steps: [
      "Open Studio to explore themes and personal modes.",
      "Choose a built-in look or import a supported .atmos theme file.",
      "Your settings and imported themes are stored locally on this device.",
    ],
  },
  {
    id: "peach",
    title: "Atmos Peach",
    summary: "Understand purchases and license activation.",
    tab: "settings",
    steps: [
      "Atmos remains usable as a free desktop experience.",
      "Purchase a Peach license through the official A5mos Studio website.",
      "Open Settings and use the Atmos Peach license section to activate your key. Never share your license key.",
    ],
  },
  {
    id: "updates",
    title: "Updates and troubleshooting",
    summary: "Know which update path applies to your installation.",
    tab: "settings",
    steps: [
      "Microsoft Store installations are updated by Microsoft Store. For a manual check, open Store, go to Library, and select Get updates.",
      "Direct-download installations use the signed updater shown in Settings → Software Updates.",
      "If media is not detected, start playback in a Windows media app. If performance feels heavy, try Balanced or Eco quality and enable Reduced Motion.",
    ],
  },
];

const TOUR_STEPS: Array<{ title: string; body: string; tab: AppNavTab; icon: typeof Home }> = [
  {
    title: "Your Atmos home",
    body: "Start here for your current scene, playback and everyday controls. This is your launch point for the rest of Atmos.",
    tab: "home",
    icon: Home,
  },
  {
    title: "Shape the atmosphere",
    body: "Explore the scenes and tune intensity and speed until the desktop feels right.",
    tab: "atmosphere",
    icon: Sparkles,
  },
  {
    title: "Bring sound into the experience",
    body: "Pulse reacts to Windows system audio when you enable it. Audio analysis stays local to your device.",
    tab: "pulse",
    icon: Activity,
  },
  {
    title: "Stay in sync",
    body: "Lyrics follows supported Windows media sessions and can use local lyric files or optional online lookup.",
    tab: "lyrics",
    icon: Music2,
  },
  {
    title: "Build your workspace",
    body: "Arrange widgets and choose the information you want close at hand.",
    tab: "widgets",
    icon: LayoutGrid,
  },
  {
    title: "Make it yours",
    body: "Explore Studio themes and personal modes, then fine-tune performance and licensing in Settings.",
    tab: "studio",
    icon: Palette,
  },
  {
    title: "You're ready",
    body: "You can replay this tour any time from Help & Guide. Store installations update through Microsoft Store; direct installations use the signed updater.",
    tab: "settings",
    icon: Settings,
  },
];

function readStoredReadIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const value = window.localStorage.getItem(INBOX_STORAGE_KEY);
    const parsed: unknown = value ? JSON.parse(value) : [];
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function AtmosCommunicationCenter({
  distributionChannel,
  appVersion,
  reducedMotion,
  onNavigate,
}: AtmosCommunicationCenterProps) {
  const [panel, setPanel] = useState<"notifications" | "help" | "tour" | null>(null);
  const [readIds, setReadIds] = useState<string[]>(readStoredReadIds);
  const [activeArticleId, setActiveArticleId] = useState("getting-started");
  const [tourIndex, setTourIndex] = useState(0);

  const messages = useMemo(() => getInboxMessages(distributionChannel, appVersion), [distributionChannel, appVersion]);
  const unreadCount = messages.filter((message) => !readIds.includes(message.id)).length;
  const activeArticle = GUIDE_ARTICLES.find((article) => article.id === activeArticleId) ?? GUIDE_ARTICLES[0]!;
  const tourStep = TOUR_STEPS[tourIndex]!;

  useEffect(() => {
    try {
      window.localStorage.setItem(INBOX_STORAGE_KEY, JSON.stringify(readIds));
    } catch {
      // The inbox remains usable for this session when storage is unavailable.
    }
  }, [readIds]);

  useEffect(() => {
    if (panel !== "tour") return;
    onNavigate(tourStep.tab);
  }, [panel, tourStep.tab, onNavigate]);

  useEffect(() => {
    if (!panel) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPanel(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [panel]);

  const markAllRead = () => setReadIds((current) => Array.from(new Set([...current, ...messages.map((message) => message.id)])));
  const markRead = (id: string) => setReadIds((current) => current.includes(id) ? current : [...current, id]);
  const beginTour = () => {
    setTourIndex(0);
    setPanel("tour");
  };
  const panelMotion = reducedMotion
    ? { duration: 0 }
    : { duration: 0.2, ease: [0.22, 1, 0.36, 1] as const };

  return (
    <div className="relative flex items-center gap-1">
      <button
        type="button"
        aria-label={"Notifications" + (unreadCount ? " (" + unreadCount + " unread)" : "")}
        aria-expanded={panel === "notifications"}
        title="Notifications"
        onClick={() => setPanel((current) => current === "notifications" ? null : "notifications")}
        className="relative flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-white/65 transition hover:bg-white/[0.08] hover:text-white"
      >
        <Bell className="h-3.5 w-3.5" />
        {unreadCount > 0 && (
          <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-[#F2A1C6]" aria-label={unreadCount + " unread messages"} />
        )}
      </button>
      <button
        type="button"
        aria-label="Help and guide"
        aria-expanded={panel === "help"}
        title="Help & Guide"
        onClick={() => setPanel((current) => current === "help" ? null : "help")}
        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-white/65 transition hover:bg-white/[0.08] hover:text-white"
      >
        <CircleHelp className="h-3.5 w-3.5" />
      </button>

      <AnimatePresence>
        {panel === "notifications" && (
          <motion.section
            key="atmos-inbox"
            role="dialog"
            aria-label="Notifications"
            initial={{ opacity: 0, y: -6, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.985 }}
            transition={panelMotion}
            className="absolute right-0 top-10 z-[90] w-[min(92vw,390px)] overflow-hidden rounded-2xl border border-white/10 bg-[#101014]/[0.98] p-3 shadow-[0_24px_80px_rgba(0,0,0,0.65)] backdrop-blur-2xl"
          >
            <div className="flex items-center justify-between gap-3 px-1 pb-2">
              <div>
                <div className="text-[13px] font-semibold text-white">Your Atmos inbox</div>
                <div className="mt-0.5 text-[10px] text-white/45">{unreadCount ? unreadCount + " unread" : "You're all caught up"} · v{appVersion}</div>
              </div>
              <div className="flex items-center gap-1">
                {unreadCount > 0 && (
                  <button type="button" onClick={markAllRead} className="rounded-lg px-2 py-1 text-[10px] text-white/55 transition hover:bg-white/[0.07] hover:text-white">
                    <CheckCheck className="mr-1 inline h-3 w-3" />Mark all read
                  </button>
                )}
                <button type="button" aria-label="Close notifications" onClick={() => setPanel(null)} className="rounded-lg p-1.5 text-white/50 hover:bg-white/[0.08] hover:text-white">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <div className="max-h-[min(62vh,440px)] space-y-2 overflow-y-auto pr-1">
              {messages.map((message) => {
                const isRead = readIds.includes(message.id);
                return (
                  <button
                    key={message.id}
                    type="button"
                    onClick={() => markRead(message.id)}
                    className="block w-full rounded-xl border border-white/[0.07] bg-white/[0.025] p-3 text-left transition hover:border-white/[0.15] hover:bg-white/[0.05]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[9px] font-semibold tracking-[0.16em] text-[var(--atmos-highlight)]">{message.category}</span>
                      <span className={"h-1.5 w-1.5 rounded-full " + (isRead ? "bg-white/15" : "bg-[#F2A1C6]")} />
                    </div>
                    <div className="mt-1.5 text-[12px] font-semibold text-white/90">{message.title}</div>
                    <p className="mt-1 text-[11px] leading-relaxed text-white/58">{message.body}</p>
                    <div className="mt-2 text-[9px] text-white/35">{isRead ? "Read" : "Select to mark as read"}</div>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between gap-2 px-1 pt-2">
              <p className="text-[9px] leading-relaxed text-white/35">
                Product announcements ship with Atmos updates. Inbox state is stored locally.
              </p>
              <button
                type="button"
                onClick={beginTour}
                className="shrink-0 rounded-lg border border-white/10 px-2.5 py-1.5 text-[9px] font-medium text-white/70 transition hover:bg-white/[0.06] hover:text-white"
              >
                Take a tour
              </button>
            </div>
          </motion.section>
        )}

        {panel === "help" && (
          <motion.section
            key="atmos-help"
            role="dialog"
            aria-label="Atmos help and guide"
            initial={{ opacity: 0, y: -6, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.985 }}
            transition={panelMotion}
            className="absolute right-0 top-10 z-[90] w-[min(94vw,600px)] overflow-hidden rounded-2xl border border-white/10 bg-[#101014]/[0.98] shadow-[0_24px_80px_rgba(0,0,0,0.65)] backdrop-blur-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] p-4">
              <div>
                <div className="flex items-center gap-2 text-[13px] font-semibold text-white"><BookOpen className="h-4 w-4 text-[var(--atmos-highlight)]" />Help & Guide</div>
                <p className="mt-1 text-[10px] text-white/45">Learn the essentials and find your way around Atmos.</p>
              </div>
              <button type="button" aria-label="Close help" onClick={() => setPanel(null)} className="rounded-lg p-1.5 text-white/50 hover:bg-white/[0.08] hover:text-white">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="grid max-h-[min(68vh,520px)] grid-cols-1 overflow-y-auto sm:grid-cols-[170px_minmax(0,1fr)]">
              <nav aria-label="Help topics" className="flex gap-1 overflow-x-auto border-b border-white/[0.07] p-2 sm:block sm:space-y-1 sm:border-b-0 sm:border-r">
                {GUIDE_ARTICLES.map((article) => (
                  <button
                    key={article.id}
                    type="button"
                    onClick={() => setActiveArticleId(article.id)}
                    aria-current={activeArticle.id === article.id ? "page" : undefined}
                    className={"shrink-0 rounded-lg px-2.5 py-2 text-left text-[10px] transition sm:block sm:w-full " + (activeArticle.id === article.id ? "bg-white/[0.09] text-white" : "text-white/50 hover:bg-white/[0.05] hover:text-white")}
                  >
                    {article.title}
                  </button>
                ))}
              </nav>
              <article className="min-w-0 p-4">
                <div className="text-[9px] font-semibold tracking-[0.18em] text-[var(--atmos-highlight)]">ATMOS FIELD GUIDE</div>
                <h2 className="mt-1.5 text-[16px] font-semibold text-white">{activeArticle.title}</h2>
                <p className="mt-1 text-[11px] text-white/50">{activeArticle.summary}</p>
                <ol className="mt-4 space-y-3">
                  {activeArticle.steps.map((step, index) => (
                    <li key={step} className="flex gap-2.5 text-[11px] leading-relaxed text-white/72">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-[9px] text-white/70">{index + 1}</span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
                  <button type="button" onClick={beginTour} className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--atmos-accent)] px-3 py-2 text-[10px] font-semibold text-white transition hover:brightness-110">
                    <Sparkles className="h-3 w-3" />Start quick tour
                  </button>
                  <button type="button" onClick={() => { onNavigate(activeArticle.tab); setPanel(null); }} className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 px-3 py-2 text-[10px] text-white/70 transition hover:bg-white/[0.06] hover:text-white">
                    Open section <ArrowUpRight className="h-3 w-3" />
                  </button>
                </div>
              </article>
            </div>
            <div className="border-t border-white/[0.07] px-4 py-2 text-[9px] text-white/35">
              Atmos {appVersion} · Publisher: A5mos Studio
            </div>
          </motion.section>
        )}

        {panel === "tour" && (
          <motion.div
            key="atmos-tour"
            role="dialog"
            aria-modal="true"
            aria-labelledby="atmos-tour-title"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={panelMotion}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4 backdrop-blur-md"
          >
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reducedMotion ? undefined : { opacity: 0, y: 8, scale: 0.985 }}
              transition={panelMotion}
              className="w-full max-w-md overflow-hidden rounded-2xl border border-white/10 bg-[#111116]/[0.98] p-5 shadow-[0_30px_100px_rgba(0,0,0,0.72)]"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="text-[9px] font-semibold tracking-[0.18em] text-[var(--atmos-highlight)]">THE ATMOS QUICK TOUR</div>
                <button type="button" aria-label="Close quick tour" onClick={() => setPanel(null)} className="rounded-lg p-1.5 text-white/50 hover:bg-white/[0.08] hover:text-white"><X className="h-3.5 w-3.5" /></button>
              </div>
              <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
                <div className="h-full rounded-full bg-[var(--atmos-highlight)] transition-all" style={{ width: (((tourIndex + 1) / TOUR_STEPS.length) * 100) + "%" }} />
              </div>
              <div className="mt-4 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.045]">
                  {(() => { const Icon = tourStep.icon; return <Icon className="h-4 w-4 text-[var(--atmos-highlight)]" />; })()}
                </div>
                <div>
                  <div className="text-[9px] uppercase tracking-[0.14em] text-white/40">Step {tourIndex + 1} of {TOUR_STEPS.length}</div>
                  <h2 id="atmos-tour-title" className="mt-0.5 text-[17px] font-semibold text-white">{tourStep.title}</h2>
                </div>
              </div>
              <p className="mt-4 text-[12px] leading-relaxed text-white/65">{tourStep.body}</p>
              <div className="mt-5 flex items-center justify-between gap-2">
                <button type="button" onClick={() => setPanel("help")} className="text-[10px] text-white/45 transition hover:text-white">All guides</button>
                <div className="flex items-center gap-2">
                  <button type="button" disabled={tourIndex === 0} onClick={() => setTourIndex((index) => Math.max(0, index - 1))} className="rounded-xl border border-white/10 px-3 py-2 text-[10px] text-white/65 transition hover:bg-white/[0.06] disabled:opacity-30">
                    <ChevronLeft className="mr-1 inline h-3 w-3" />Back
                  </button>
                  <button type="button" onClick={() => tourIndex === TOUR_STEPS.length - 1 ? setPanel(null) : setTourIndex((index) => Math.min(TOUR_STEPS.length - 1, index + 1))} className="rounded-xl bg-[var(--atmos-accent)] px-3.5 py-2 text-[10px] font-semibold text-white transition hover:brightness-110">
                    {tourIndex === TOUR_STEPS.length - 1 ? "Finish" : "Continue"}
                    {tourIndex !== TOUR_STEPS.length - 1 && <ChevronRight className="ml-1 inline h-3 w-3" />}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
