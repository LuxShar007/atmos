import { describe, expect, it } from "vitest";
import { getSessionRecipe } from "@/features/atmosphere/SmartSessionsCard";
import type { AppSnapshot } from "@/types/contracts";

function snapshot(pulseStatus: "active" | "disabled" = "disabled", peach = false) {
  return {
    pulse: { status: pulseStatus },
    ...(peach
      ? {
          license: {
            edition: "peach",
            status: "activated",
            entitlements: ["peach.premium_scenes"],
          },
        }
      : {}),
  } as unknown as AppSnapshot;
}

describe("getSessionRecipe", () => {
  it("selects the daytime focus recipe", () => {
    const recipe = getSessionRecipe(snapshot(), new Date(2026, 5, 2, 12, 0));
    expect(recipe.id).toBe("day");
    expect(recipe.sceneId).toBe("focus");
    expect(recipe.albumArtTint).toBe(false);
  });

  it("selects the evening drift recipe", () => {
    const recipe = getSessionRecipe(snapshot(), new Date(2026, 5, 2, 20, 0));
    expect(recipe.id).toBe("evening");
    expect(recipe.sceneId).toBe("drift");
  });

  it("selects the late-night recipe across midnight", () => {
    const late = getSessionRecipe(snapshot(), new Date(2026, 5, 2, 23, 0));
    const early = getSessionRecipe(snapshot(), new Date(2026, 5, 2, 3, 0));
    expect(late.id).toBe("night");
    expect(early.id).toBe("night");
    expect(late.sceneId).toBe("still");
  });

  it("uses audio-reactive Pulse only when the Peach entitlement is active", () => {
    const freeRecipe = getSessionRecipe(snapshot("active"), new Date(2026, 5, 2, 20, 0));
    const peachRecipe = getSessionRecipe(snapshot("active", true), new Date(2026, 5, 2, 20, 0));
    expect(freeRecipe.id).toBe("evening");
    expect(peachRecipe.id).toBe("audio");
    expect(peachRecipe.sceneId).toBe("pulse");
  });
});
