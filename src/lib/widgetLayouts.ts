import type { WidgetConfig } from "@/types/contracts";

export interface WidgetVisualOverride {
  zIndex?: number;
  blurPx?: number;
  accentColor?: string | null;
  imageUrl?: string | null;
  countdownLabel?: string;
  countdownTargetIso?: string;
  focusGoal?: string;
  spectrumSensitivity?: number;
}

export interface DesktopWidgetLayoutPreset {
  id: string;
  name: string;
  updatedAt: string;
  widgets: WidgetConfig[];
  overrides: Record<string, WidgetVisualOverride>;
}

const OVERRIDES_KEY = "atmos.widget.overrides.v2";
const LAYOUTS_KEY = "atmos.widget.layouts.v2";
const ACTIVE_LAYOUT_KEY = "atmos.widget.activeLayout.v2";
const GRID_SNAP_KEY = "atmos.widget.gridSnap.v2";

export type WidgetSizePreset = "compact" | "standard" | "large" | "wide";

export const WIDGET_SIZE_DIMENSIONS: Record<WidgetSizePreset, { width: number; height: number }> = {
  compact: { width: 220, height: 120 },
  standard: { width: 280, height: 170 },
  large: { width: 340, height: 240 },
  wide: { width: 420, height: 150 },
};

export function snapToGrid(value: number, gridSize = 2, enabled = true): number {
  if (!enabled || gridSize <= 1) return value;
  return Math.round(value / gridSize) * gridSize;
}

export function readGridSnapEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(GRID_SNAP_KEY);
    return raw === null ? true : raw === "true";
  } catch {
    return true;
  }
}

export function writeGridSnapEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(GRID_SNAP_KEY, String(enabled));
  } catch {
    // ignore storage quota errors
  }
}

export function readWidgetOverrides(): Record<string, WidgetVisualOverride> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(OVERRIDES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, WidgetVisualOverride>) : {};
  } catch {
    return {};
  }
}

export function writeWidgetOverrides(overrides: Record<string, WidgetVisualOverride>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(OVERRIDES_KEY, JSON.stringify(overrides));
  } catch {
    // ignore storage quota errors
  }
}

export function readSavedLayouts(): DesktopWidgetLayoutPreset[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LAYOUTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as DesktopWidgetLayoutPreset[]) : [];
  } catch {
    return [];
  }
}

export function writeSavedLayouts(layouts: DesktopWidgetLayoutPreset[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LAYOUTS_KEY, JSON.stringify(layouts));
  } catch {
    // ignore storage quota errors
  }
}

export function readActiveLayoutId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(ACTIVE_LAYOUT_KEY);
  } catch {
    return null;
  }
}

export function writeActiveLayoutId(id: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (id) window.localStorage.setItem(ACTIVE_LAYOUT_KEY, id);
    else window.localStorage.removeItem(ACTIVE_LAYOUT_KEY);
  } catch {
    // ignore
  }
}

export function exportLayoutJson(
  name: string,
  widgets: WidgetConfig[],
  overrides: Record<string, WidgetVisualOverride>,
): string {
  const payload: DesktopWidgetLayoutPreset = {
    id: `layout-${Date.now()}`,
    name: name.trim() || "Atmos Desktop Layout",
    updatedAt: new Date().toISOString(),
    widgets,
    overrides,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseImportedLayoutJson(raw: string): DesktopWidgetLayoutPreset | null {
  try {
    const parsed = JSON.parse(raw) as Partial<DesktopWidgetLayoutPreset>;
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.widgets)) {
      return null;
    }
    const validWidgets = parsed.widgets.filter(
      (w): w is WidgetConfig =>
        Boolean(w) &&
        typeof w.id === "string" &&
        typeof w.kind === "string" &&
        typeof w.x === "number" &&
        typeof w.y === "number" &&
        typeof w.width === "number" &&
        typeof w.height === "number",
    );
    if (validWidgets.length === 0) return null;
    return {
      id: typeof parsed.id === "string" ? parsed.id : `imported-${Date.now()}`,
      name: typeof parsed.name === "string" && parsed.name.trim() ? parsed.name.trim() : "Imported Layout",
      updatedAt: new Date().toISOString(),
      widgets: validWidgets,
      overrides: parsed.overrides && typeof parsed.overrides === "object" ? parsed.overrides : {},
    };
  } catch {
    return null;
  }
}
