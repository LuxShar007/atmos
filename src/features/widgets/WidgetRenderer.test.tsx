import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { MediaState, PulseState, WidgetConfig } from "@/types/contracts";
import { WidgetRenderer } from "./WidgetRenderer";

const media: MediaState = {
  availability: "available",
  statusMessage: null,
  activeSession: {
    sessionId: "session-1",
    appId: "test-player",
    title: "Test Track",
    artist: "Test Artist",
    album: "Test Album",
    playbackStatus: "playing",
    isCurrent: true,
  },
  sessions: [],
  artworkDataUrl: null,
  positionSecs: 12,
  durationSecs: 180,
  capabilities: {
    canPlay: true,
    canPause: true,
    canNext: true,
    canPrevious: true,
  },
};

const pulse: PulseState = {
  status: "disabled",
  config: {
    enabled: false,
    selectedDeviceId: null,
    sensitivity: 0.5,
    animationIntensity: 1,
    bassGain: 1,
    midGain: 1,
    highGain: 1,
  },
  activeDeviceName: null,
  message: null,
  devices: [],
};

function widget(kind: WidgetConfig["kind"], customText: string | null = null): WidgetConfig {
  return {
    id: "widget-test",
    kind,
    title: kind,
    visible: true,
    x: 20,
    y: 20,
    width: 280,
    height: 110,
    opacity: 1,
    customText,
    useThemeAccent: true,
  };
}

describe("Wallpaper WidgetRenderer interactions", () => {
  it("sends Play/Pause and skip actions from the Now Playing widget", () => {
    const onControlMedia = vi.fn();
    render(
      <WidgetRenderer
        widget={widget("now-playing", "standard")}
        media={media}
        pulse={pulse}
        activeSceneId="drift"
        onSelectScene={vi.fn()}
        onControlMedia={onControlMedia}
        compact
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    fireEvent.click(screen.getByRole("button", { name: "Next track" }));
    fireEvent.click(screen.getByRole("button", { name: "Previous track" }));

    expect(onControlMedia).toHaveBeenNthCalledWith(1, "pause");
    expect(onControlMedia).toHaveBeenNthCalledWith(2, "next");
    expect(onControlMedia).toHaveBeenNthCalledWith(3, "previous");
  });

  it("renders the Ambient Clock as only a transparent digital timestamp", () => {
    const { container } = render(
      <WidgetRenderer
        widget={widget("ambient-clock", "24h")}
        media={media}
        pulse={pulse}
        activeSceneId="drift"
        onSelectScene={vi.fn()}
        onControlMedia={vi.fn()}
        compact
      />,
    );

    const clock = screen.getByRole("timer");
    expect(clock).toHaveTextContent(/^\d{2}:\d{2}$/);
    const root = container.firstElementChild as HTMLElement;
    expect(root.style.background).toBe("transparent");
    expect(root.style.backdropFilter).toBe("none");
    expect(root.style.getPropertyValue("-webkit-backdrop-filter")).toBe("none");
    expect(container.firstElementChild).not.toHaveClass("rounded-2xl");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
