import { describe, expect, it } from "vitest";
import {
  DEFAULT_COMPANION_LAYOUT,
  moveCompanionSection,
  normalizeCompanionLayout,
} from "./companionLayout";

describe("companion layout preferences", () => {
  it("keeps safe defaults for invalid stored data", () => {
    expect(normalizeCompanionLayout(null)).toEqual(DEFAULT_COMPANION_LAYOUT);
  });

  it("clamps panel width and restores missing section IDs in a valid order", () => {
    const layout = normalizeCompanionLayout({
      panelWidth: 900,
      density: "compact",
      visibleSections: { scenes: false },
      sectionOrder: ["actions", "scenes", "actions", "unknown"],
    });
    expect(layout.panelWidth).toBe(520);
    expect(layout.density).toBe("compact");
    expect(layout.visibleSections.scenes).toBe(false);
    expect(layout.sectionOrder).toEqual(["actions", "scenes", "player", "cover", "lyrics"]);
  });

  it("moves a selected panel group up and down without losing other sections", () => {
    const moved = moveCompanionSection(DEFAULT_COMPANION_LAYOUT.sectionOrder, "cover", -1);
    expect(moved).toEqual(["player", "cover", "scenes", "lyrics", "actions"]);
    expect(moveCompanionSection(moved, "cover", 1)).toEqual(
      DEFAULT_COMPANION_LAYOUT.sectionOrder,
    );
  });
});
