export type CompanionSectionId = "player" | "scenes" | "cover" | "lyrics" | "actions";
export type CompanionDensity = "compact" | "comfortable";

export interface CompanionLayoutSettings {
  panelWidth: number;
  density: CompanionDensity;
  visibleSections: Record<CompanionSectionId, boolean>;
  sectionOrder: CompanionSectionId[];
}

export const COMPANION_SECTIONS: ReadonlyArray<{
  id: CompanionSectionId;
  label: string;
}> = [
  { id: "player", label: "Now Playing" },
  { id: "scenes", label: "Scene switcher" },
  { id: "cover", label: "Cover background" },
  { id: "lyrics", label: "Lyrics & widgets" },
  { id: "actions", label: "Quick actions" },
];

export const DEFAULT_COMPANION_LAYOUT: CompanionLayoutSettings = {
  panelWidth: 386,
  density: "comfortable",
  visibleSections: {
    player: true,
    scenes: true,
    cover: true,
    lyrics: true,
    actions: true,
  },
  sectionOrder: ["player", "scenes", "cover", "lyrics", "actions"],
};

const STORAGE_KEY = "atmos.companion.layout.v1";
const CHANGE_EVENT = "atmos:companion-layout-changed";

const isSectionId = (value: unknown): value is CompanionSectionId =>
  typeof value === "string" &&
  COMPANION_SECTIONS.some((section) => section.id === value);

export function normalizeCompanionLayout(value: unknown): CompanionLayoutSettings {
  if (!value || typeof value !== "object") return DEFAULT_COMPANION_LAYOUT;
  const candidate = value as Partial<CompanionLayoutSettings>;
  const visible: Partial<Record<CompanionSectionId, boolean>> =
    candidate.visibleSections && typeof candidate.visibleSections === "object"
      ? candidate.visibleSections as Partial<Record<CompanionSectionId, boolean>>
      : {};
  const rawOrder = Array.isArray(candidate.sectionOrder)
    ? candidate.sectionOrder.filter(isSectionId)
    : [];
  const sectionOrder = [
    ...new Set(rawOrder),
    ...DEFAULT_COMPANION_LAYOUT.sectionOrder.filter((id) => !rawOrder.includes(id)),
  ];
  const width = Number(candidate.panelWidth);
  return {
    panelWidth: Number.isFinite(width) ? Math.max(320, Math.min(520, Math.round(width / 10) * 10)) : 386,
    density: candidate.density === "compact" ? "compact" : "comfortable",
    visibleSections: {
      player: visible.player !== false,
      scenes: visible.scenes !== false,
      cover: visible.cover !== false,
      lyrics: visible.lyrics !== false,
      actions: visible.actions !== false,
    },
    sectionOrder,
  };
}

export function readCompanionLayoutSettings(): CompanionLayoutSettings {
  if (typeof window === "undefined") return DEFAULT_COMPANION_LAYOUT;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? normalizeCompanionLayout(JSON.parse(raw)) : DEFAULT_COMPANION_LAYOUT;
  } catch {
    return DEFAULT_COMPANION_LAYOUT;
  }
}

export function writeCompanionLayoutSettings(settings: CompanionLayoutSettings): void {
  if (typeof window === "undefined") return;
  const normalized = normalizeCompanionLayout(settings);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Companion layout remains usable for this session if storage is unavailable.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function subscribeCompanionLayoutSettings(
  listener: (settings: CompanionLayoutSettings) => void,
): () => void {
  if (typeof window === "undefined") return () => undefined;
  const refresh = () => listener(readCompanionLayoutSettings());
  window.addEventListener(CHANGE_EVENT, refresh);
  window.addEventListener("storage", refresh);
  return () => {
    window.removeEventListener(CHANGE_EVENT, refresh);
    window.removeEventListener("storage", refresh);
  };
}

export function moveCompanionSection(
  order: CompanionSectionId[],
  section: CompanionSectionId,
  direction: -1 | 1,
): CompanionSectionId[] {
  const next = [...order];
  const from = next.indexOf(section);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= next.length) return next;
  [next[from], next[to]] = [next[to]!, next[from]!];
  return next;
}
