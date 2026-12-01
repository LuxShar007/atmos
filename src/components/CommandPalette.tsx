import { useEffect, useMemo, useState } from "react";
import { Command, Search } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { LYRICS_MOTION_PRESETS } from "@/features/lyrics/lyricsMotions";
import { SCENE_CATALOG } from "@/features/scenes/sceneCatalog";
import type {
  AppNavTab,
  AppSettings,
  AppSnapshot,
  SceneId,
} from "@/types/contracts";

interface CommandAction {
  id: string;
  group: string;
  label: string;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  snapshot: AppSnapshot;
  onNavigate: (tab: AppNavTab) => void;
  onSelectScene: (sceneId: SceneId) => void;
  onSelectTheme: (themeId: string) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onToggleWallpaper: () => void;
  onToggleCompanion: () => void;
  onToggleLockscreen: () => void;
}

export function CommandPalette({
  open,
  onClose,
  snapshot,
  onNavigate,
  onSelectScene,
  onSelectTheme,
  onUpdateSettings,
  onToggleWallpaper,
  onToggleCompanion,
  onToggleLockscreen,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);

  const actions = useMemo<CommandAction[]>(() => {
    const list: CommandAction[] = [
      { id: "nav-home", group: "Navigate", label: "Go to Home", run: () => onNavigate("home") },
      {
        id: "nav-atmo",
        group: "Navigate",
        label: "Go to Atmosphere",
        run: () => onNavigate("atmosphere"),
      },
      { id: "nav-pulse", group: "Navigate", label: "Go to Pulse", run: () => onNavigate("pulse") },
      { id: "nav-lyrics", group: "Navigate", label: "Go to Lyrics", run: () => onNavigate("lyrics") },
      {
        id: "nav-widgets",
        group: "Navigate",
        label: "Go to Widgets",
        run: () => onNavigate("widgets"),
      },
      { id: "nav-studio", group: "Navigate", label: "Go to Studio", run: () => onNavigate("studio") },
      {
        id: "nav-settings",
        group: "Navigate",
        label: "Go to Settings",
        run: () => onNavigate("settings"),
      },
      {
        id: "disp-wall",
        group: "Display",
        label: snapshot.settings.desktopWallpaperEnabled
          ? "Turn Off Home Screen Display"
          : "Turn On Home Screen Display",
        run: onToggleWallpaper,
      },
      {
        id: "disp-orb",
        group: "Display",
        label: snapshot.settings.companionVisible ? "Hide Atmos Orb" : "Show Atmos Orb",
        run: onToggleCompanion,
      },
      {
        id: "disp-minidot",
        group: "Display",
        label: snapshot.settings.companionMiniDot
          ? "Switch Orb to Crystal Ball"
          : "Switch Orb to Mini Dot",
        run: () => onUpdateSettings({ companionMiniDot: !snapshot.settings.companionMiniDot }),
      },
      {
        id: "disp-lock",
        group: "Display",
        label: "Launch Live Lock Screen",
        run: onToggleLockscreen,
      },
      {
        id: "edge-orbit",
        group: "Edge Light",
        label: "Screen Edge Light: Beat Orbit",
        run: () => onUpdateSettings({ screenEdgeLight: "beat-orbit" }),
      },
      {
        id: "edge-steady",
        group: "Edge Light",
        label: "Screen Edge Light: Steady Glow",
        run: () => onUpdateSettings({ screenEdgeLight: "steady" }),
      },
      {
        id: "edge-off",
        group: "Edge Light",
        label: "Screen Edge Light: Off",
        run: () => onUpdateSettings({ screenEdgeLight: "off" }),
      },
    ];

    for (const sc of SCENE_CATALOG) {
      list.push({
        id: `scene-${sc.id}`,
        group: "Scene",
        label: `Scene: ${sc.name}`,
        run: () => onSelectScene(sc.id),
      });
    }

    for (const preset of LYRICS_MOTION_PRESETS) {
      list.push({
        id: `lyric-${preset.id}`,
        group: "Lyrics Motion",
        label: `Lyrics Motion: ${preset.label}`,
        run: () => onUpdateSettings({ lyricsMotionPreset: preset.id }),
      });
    }

    for (const { theme } of snapshot.themes) {
      list.push({
        id: `theme-${theme.id}`,
        group: "Theme",
        label: `Theme: ${theme.name}`,
        run: () => onSelectTheme(theme.id),
      });
    }

    return list;
  }, [
    snapshot.settings.desktopWallpaperEnabled,
    snapshot.settings.companionVisible,
    snapshot.settings.companionMiniDot,
    snapshot.themes,
    onNavigate,
    onSelectScene,
    onSelectTheme,
    onUpdateSettings,
    onToggleWallpaper,
    onToggleCompanion,
    onToggleLockscreen,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions.slice(0, 12);
    return actions
      .filter((a) => a.label.toLowerCase().includes(q) || a.group.toLowerCase().includes(q))
      .slice(0, 14);
  }, [actions, query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0,
        );
      } else if (e.key === "Enter") {
        e.preventDefault();
        const item = filtered[selectedIndex];
        if (item) {
          item.run();
          onClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, filtered, selectedIndex, onClose]);

  const reducedMotion = snapshot.settings.reducedMotion;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={reducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reducedMotion ? undefined : { opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-20 backdrop-blur-md"
        >
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: -8, scale: 0.96 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="atmos-glass w-full max-w-lg overflow-hidden rounded-2xl shadow-2xl"
          >
            <div className="flex items-center gap-3 border-b border-white/[0.08] px-4 py-3">
              <Search className="h-4 w-4 text-[var(--atmos-highlight)]" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedIndex(0);
                }}
                placeholder="Search scenes, lyrics motions, themes, displays..."
                className="flex-1 bg-transparent text-[13px] text-white placeholder:text-white/40 outline-none"
              />
              <span className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] text-white/50">
                <Command className="h-2.5 w-2.5" />K
              </span>
            </div>

            <div className="max-h-80 overflow-y-auto p-2">
              {filtered.length === 0 ? (
                <div className="px-3 py-6 text-center text-[12px] text-[var(--atmos-text-secondary)]">
                  No matching actions
                </div>
              ) : (
                filtered.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => {
                      item.run();
                      onClose();
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] transition-colors ${
                      idx === selectedIndex
                        ? "bg-[rgba(var(--atmos-accent-rgb),0.22)] text-white"
                        : "text-[var(--atmos-text-primary)] hover:bg-white/[0.05]"
                    }`}
                  >
                    <span>{item.label}</span>
                    <span className="text-[11px] text-[var(--atmos-text-secondary)]">
                      {item.group}
                    </span>
                  </button>
                ))
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
