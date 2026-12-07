import { describe, expect, it } from "vitest";
import {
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
});
