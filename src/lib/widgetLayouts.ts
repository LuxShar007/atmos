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
const GRID_SPACING_KEY = "atmos.widget.gridSpacing.v2";

export type WidgetSizePreset = "compact" | "standard" | "large" | "wide";

export const WIDGET_SIZE_DIMENSIONS: Record<WidgetSizePreset, { width: number; height: number }> = {
  compact: { width: 224, height: 124 },
  standard: { width: 288, height: 172 },
  large: { width: 344, height: 244 },
  wide: { width: 420, height: 152 },
};

export const GRID_SPACING_OPTIONS = [8, 12, 16, 24] as const;

export function snapToGrid(value: number, gridSize = 12, enabled = true): number {
  if (!enabled || gridSize <= 1) return value;
  return Math.round(value / gridSize) * gridSize;
}

export function readGridSpacing(): number {
  if (typeof window === "undefined") return 12;
  try {
    const raw = Number(window.localStorage.getItem(GRID_SPACING_KEY));
    return Number.isFinite(raw) && raw >= 4 && raw <= 48 ? raw : 12;
  } catch {
    return 12;
  }
}

export function writeGridSpacing(spacing: number): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(GRID_SPACING_KEY, String(spacing));
  } catch {
    // ignore storage quota errors
  }
}

export interface AlignmentSnapResult {
  x: number;
  y: number;
  guideX: number | null;
  guideY: number | null;
}

/**
 * Computes subtle magnetic alignment guides against canvas centerlines and sibling edges/centers.
 */
export function computeAlignmentGuides(
  movingId: string,
  candidateX: number,
  candidateY: number,
  width: number,
  height: number,
  canvasWidth: number,
  canvasHeight: number,
  siblings: ReadonlyArray<WidgetConfig>,
  threshold = 7,
): AlignmentSnapResult {
  let snappedX = candidateX;
  let snappedY = candidateY;
  let guideX: number | null = null;
  let guideY: number | null = null;

  const movingCenterX = candidateX + width / 2;
  const movingCenterY = candidateY + height / 2;
  const canvasCenterX = canvasWidth / 2;
  const canvasCenterY = canvasHeight / 2;

  if (Math.abs(movingCenterX - canvasCenterX) <= threshold) {
    snappedX = Math.round(canvasCenterX - width / 2);
    guideX = Math.round(canvasCenterX);
  }
  if (Math.abs(movingCenterY - canvasCenterY) <= threshold) {
    snappedY = Math.round(canvasCenterY - height / 2);
    guideY = Math.round(canvasCenterY);
  }

  for (const sibling of siblings) {
    if (!sibling.visible || sibling.id === movingId) continue;

    if (guideX === null) {
      if (Math.abs(candidateX - sibling.x) <= threshold) {
        snappedX = sibling.x;
        guideX = sibling.x;
      } else if (Math.abs(candidateX + width - (sibling.x + sibling.width)) <= threshold) {
        snappedX = sibling.x + sibling.width - width;
        guideX = sibling.x + sibling.width;
      } else if (Math.abs(movingCenterX - (sibling.x + sibling.width / 2)) <= threshold) {
        snappedX = Math.round(sibling.x + sibling.width / 2 - width / 2);
        guideX = Math.round(sibling.x + sibling.width / 2);
      }
    }

    if (guideY === null) {
      if (Math.abs(candidateY - sibling.y) <= threshold) {
        snappedY = sibling.y;
        guideY = sibling.y;
      } else if (Math.abs(candidateY + height - (sibling.y + sibling.height)) <= threshold) {
        snappedY = sibling.y + sibling.height - height;
        guideY = sibling.y + sibling.height;
      } else if (Math.abs(movingCenterY - (sibling.y + sibling.height / 2)) <= threshold) {
        snappedY = Math.round(sibling.y + sibling.height / 2 - height / 2);
        guideY = Math.round(sibling.y + sibling.height / 2);
      }
    }
  }

  return { x: snappedX, y: snappedY, guideX, guideY };
}

/**
 * Clamps an expanded panel's top-left position within viewport bounds so it never clips off-screen.
 */
export function clampExpandedPanelPosition(
  anchorX: number,
  anchorY: number,
  panelWidth: number,
  panelHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  margin = 16,
): { left: number; top: number } {
  const maxLeft = Math.max(margin, viewportWidth - panelWidth - margin);
  const maxTop = Math.max(margin, viewportHeight - panelHeight - margin);
  return {
    left: Math.round(Math.min(maxLeft, Math.max(margin, anchorX))),
    top: Math.round(Math.min(maxTop, Math.max(margin, anchorY))),
  };
}

/**
 * Keep a floating widget fully visible on the selected monitor while allowing
 * placement anywhere in that monitor's usable viewport.
 */
export function clampWidgetPosition(
  x: number,
  y: number,
  widgetWidth: number,
  widgetHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  margin = 12,
): { x: number; y: number } {
  const safeMargin = Math.max(0, Number.isFinite(margin) ? margin : 0);
  const safeWidth = Math.max(0, Number.isFinite(widgetWidth) ? widgetWidth : 0);
  const safeHeight = Math.max(0, Number.isFinite(widgetHeight) ? widgetHeight : 0);
  const safeViewportWidth = Math.max(0, Number.isFinite(viewportWidth) ? viewportWidth : 0);
  const safeViewportHeight = Math.max(0, Number.isFinite(viewportHeight) ? viewportHeight : 0);
  const maxX = Math.max(safeMargin, safeViewportWidth - safeWidth - safeMargin);
  const maxY = Math.max(safeMargin, safeViewportHeight - safeHeight - safeMargin);
  const candidateX = Number.isFinite(x) ? x : safeMargin;
  const candidateY = Number.isFinite(y) ? y : safeMargin;

  return {
    x: Math.round(Math.min(maxX, Math.max(safeMargin, candidateX))),
    y: Math.round(Math.min(maxY, Math.max(safeMargin, candidateY))),
  };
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
