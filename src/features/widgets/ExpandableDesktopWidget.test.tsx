import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ExpandableDesktopWidget } from "@/features/widgets/ExpandableDesktopWidget";
import type { MediaState, PulseState, WidgetConfig } from "@/types/contracts";

const MEDIA_MOCK: MediaState = {
  availability: "available",
  statusMessage: null,
  sessions: [],
  activeSession: {
    sessionId: "s1",
    appId: "Spotify.exe",
    title: "Midnight City",
    artist: "M83",
    album: "Hurry Up, We're Dreaming",
    playbackStatus: "playing",
    isCurrent: true,
  },
  artworkDataUrl: null,
  positionSecs: 42,
  durationSecs: 243,
  capabilities: {
    canPlay: true,
    canPause: true,
    canNext: true,
    canPrevious: true,
  },
};

const PULSE_MOCK: PulseState = {
  status: "disabled",
  config: {
    enabled: false,
    selectedDeviceId: null,
    sensitivity: 1,
    animationIntensity: 1,
    bassGain: 1,
    midGain: 1,
    highGain: 1,
  },
  activeDeviceName: null,
  message: null,
  devices: [],
};

function makeWidget(overrides: Partial<WidgetConfig> = {}): WidgetConfig {
  return {
    id: "w-now-playing",
    kind: "now-playing",
    title: "Now Playing",
    visible: true,
    x: 40,
    y: 40,
    width: 300,
    height: 170,
    opacity: 0.9,
    customText: "standard",
    useThemeAccent: true,
    ...overrides,
  };
}

describe("ExpandableDesktopWidget", () => {
  it("renders compact capsule with quick playback control and expands on click", () => {
    const onToggleExpand = vi.fn();
    const onCollapse = vi.fn();
    const onControlMedia = vi.fn();

    render(
      <ExpandableDesktopWidget
        widget={makeWidget()}
        expanded={false}
        onToggleExpand={onToggleExpand}
        onCollapse={onCollapse}
        media={MEDIA_MOCK}
        pulse={PULSE_MOCK}
        activeSceneId="aurora"
        onSelectScene={vi.fn()}
        onControlMedia={onControlMedia}
        suspended={false}
        reducedMotion
        motionPreset="fluid-focus"
        qualityProfile="balanced"
        editMode={false}
      />,
    );

    expect(screen.getByText("Midnight City")).toBeInTheDocument();
    expect(screen.getByText("M83")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Pause playback" }));
    expect(onControlMedia).toHaveBeenCalledWith("pause");
    expect(onToggleExpand).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Expand Now Playing" }));
    expect(onToggleExpand).toHaveBeenCalledTimes(1);
  });

  it("supports Escape dismissal and clamps expanded panel inside viewport bounds", () => {
    const onCollapse = vi.fn();
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1366 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 768 });

    const { container } = render(
      <ExpandableDesktopWidget
        widget={makeWidget({ x: 1290, y: 700, width: 300, height: 180 })}
        expanded
        onToggleExpand={vi.fn()}
        onCollapse={onCollapse}
        media={MEDIA_MOCK}
        pulse={PULSE_MOCK}
        activeSceneId="aurora"
        onSelectScene={vi.fn()}
        onControlMedia={vi.fn()}
        suspended={false}
        reducedMotion
        motionPreset="fluid-focus"
        qualityProfile="power-saver"
        editMode={false}
      />,
    );

    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper.style.left).toBe("1050px");
    expect(wrapper.style.top).toBe("572px");

    expect(screen.getByRole("dialog", { name: "Now Playing expanded" })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onCollapse).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Collapse Now Playing" }));
    expect(onCollapse).toHaveBeenCalledTimes(2);
  });
});
