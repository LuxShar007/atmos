import { describe, expect, it } from "vitest";
import {
  clampExpandedPanelPosition,
  clampWidgetPosition,
  computeAlignmentGuides,
  exportLayoutJson,
  parseImportedLayoutJson,
  snapToGrid,
} from "@/lib/widgetLayouts";
import type { WidgetConfig } from "@/types/contracts";

describe("widgetLayouts", () => {
  it("snaps coordinates to grid when enabled and leaves raw when disabled", () => {
    expect(snapToGrid(23, 16, true)).toBe(16);
    expect(snapToGrid(25, 16, true)).toBe(32);
    expect(snapToGrid(25, 16, false)).toBe(25);
  });

  it("exports and imports widget layouts with overrides", () => {
    const widgets: WidgetConfig[] = [
      {
        id: "w-now-playing",
        kind: "now-playing",
        title: "Now Playing",
        visible: true,
        x: 32,
        y: 48,
        width: 280,
        height: 170,
        opacity: 0.9,
        customText: "standard",
        useThemeAccent: true,
      },
    ];
    const json = exportLayoutJson("Night Desk", widgets, {
      "w-now-playing": { zIndex: 3, blurPx: 8 },
    });
    const parsed = parseImportedLayoutJson(json);
    expect(parsed).not.toBeNull();
    expect(parsed?.name).toBe("Night Desk");
    expect(parsed?.widgets).toHaveLength(1);
    expect(parsed?.overrides["w-now-playing"]?.zIndex).toBe(3);
    expect(parseImportedLayoutJson("{bad-json")).toBeNull();
  });

  it("clamps expanded panels inside 1920x1080 and 1366x768 viewport bounds", () => {
    const clamped1080 = clampExpandedPanelPosition(1850, 990, 320, 200, 1920, 1080, 16);
    expect(clamped1080).toEqual({ left: 1584, top: 864 });

    const clamped768 = clampExpandedPanelPosition(1250, 700, 320, 200, 1366, 768, 16);
    expect(clamped768).toEqual({ left: 1030, top: 552 });
  });

  it("allows widget placement across large desktop viewports and keeps the whole widget visible", () => {
    expect(clampWidgetPosition(3200, 1700, 420, 240, 3840, 2160)).toEqual({
      x: 3200,
      y: 1700,
    });
    expect(clampWidgetPosition(3790, 2100, 420, 240, 3840, 2160)).toEqual({
      x: 3408,
      y: 1908,
    });
    expect(clampWidgetPosition(-200, -100, 420, 240, 1920, 1080)).toEqual({
      x: 12,
      y: 12,
    });
  });

  it("computes magnetic alignment guides against canvas centerlines and siblings", () => {
    const sibling: WidgetConfig = {
      id: "w-clock",
      kind: "ambient-clock",
      title: "Clock",
      visible: true,
      x: 120,
      y: 80,
      width: 240,
      height: 120,
      opacity: 0.9,
      customText: "24h",
      useThemeAccent: false,
    };

    const aligned = computeAlignmentGuides("w-now-playing", 124, 240, 280, 160, 800, 470, [sibling], 7);
    expect(aligned.x).toBe(120);
    expect(aligned.guideX).toBe(120);
  });
});
