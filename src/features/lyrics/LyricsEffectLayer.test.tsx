import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LyricsEffectLayer } from "@/features/lyrics/LyricsEffectLayer";

afterEach(() => cleanup());

describe("LyricsEffectLayer suspension", () => {
  it("removes looping cloud animations while the lyrics stage is suspended", () => {
    const { container, rerender } = render(
      <LyricsEffectLayer
        motionPreset="cloud-drift"
        motionIntensity={1}
        reducedMotion={false}
        suspended={false}
      />,
    );

    expect(container.querySelectorAll(".atmos-cloud-puff")).toHaveLength(3);

    rerender(
      <LyricsEffectLayer
        motionPreset="cloud-drift"
        motionIntensity={1}
        reducedMotion={false}
        suspended
      />,
    );

    expect(container.querySelectorAll(".atmos-cloud-puff")).toHaveLength(0);
  });

  it("keeps cloud animations disabled when reduced motion is enabled", () => {
    const { container } = render(
      <LyricsEffectLayer
        motionPreset="cloud-drift"
        motionIntensity={1}
        reducedMotion
        suspended={false}
      />,
    );

    expect(container.querySelectorAll(".atmos-cloud-puff")).toHaveLength(0);
  });
});
