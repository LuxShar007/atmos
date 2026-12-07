import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WidgetRenderer } from "@/features/widgets/WidgetRenderer";
import { LyricsStage } from "@/features/lyrics/LyricsStage";
import { parseLrcContent } from "@/lib/lrcParser";
import type { MediaState, PulseState, WidgetConfig } from "@/types/contracts";

const SAMPLE_MEDIA: MediaState = {
  availability: "available",
  statusMessage: null,
  activeSession: {
    sessionId: "spotify",
    appId: "Spotify.exe",
    title: "Midnight City",
    artist: "M83",
    album: "Hurry Up, We're Dreaming",
    playbackStatus: "playing",
    isCurrent: true,
  },
  sessions: [],
  artworkDataUrl: null,
  positionSecs: 42,
  durationSecs: 244,
  capabilities: {
    canPlay: true,
    canPause: true,
    canNext: true,
    canPrevious: true,
  },
};

const SAMPLE_PULSE: PulseState = {
  status: "active",
  config: {
    enabled: true,
    selectedDeviceId: null,
    sensitivity: 1.1,
    animationIntensity: 0.8,
    bassGain: 1.0,
    midGain: 1.0,
    highGain: 1.0,
  },
  activeDeviceName: "Default Output",
  message: null,
  devices: [],
};

function makeWidget(id: string, kind: WidgetConfig["kind"]): WidgetConfig {
  return {
    id,
    kind,
    title: id,
    visible: true,
    x: 4,
    y: 8,
    width: 280,
    height: 160,
    opacity: 0.85,
    customText: null,
    useThemeAccent: true,
  };
}

const SAMPLE_PARSED_LYRICS = parseLrcContent(
  [
    "[00:10.00] Waiting in a car",
    "[00:14.00] Waiting for a ride in the dark",
    "[00:18.00] The night city grows",
    "[00:22.00] Look and see her eyes, they glow",
    "[00:26.00] Waiting in a car",
    "[00:30.00] Waiting for the right time",
  ].join("\n"),
);

describe("Atmos Desktop & Motion Performance Benchmark", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("measures timers, rAF loops, render cost, and heap across scenarios", () => {
    let intervalsCreated = 0;
    let rafScheduled = 0;
    const realSetInterval = window.setInterval.bind(window);
    const realRaf = window.requestAnimationFrame.bind(window);

    vi.spyOn(window, "setInterval").mockImplementation(((
      cb: TimerHandler,
      delay?: number,
      ...args: unknown[]
    ) => {
      intervalsCreated += 1;
      return realSetInterval(cb, delay, ...args);
    }) as typeof window.setInterval);

    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafScheduled += 1;
      return realRaf(cb);
    });

    const noop = () => {};

    // 1. One widget active (now-playing)
    intervalsCreated = 0;
    rafScheduled = 0;
    const t1Start = performance.now();
    render(
      <WidgetRenderer
        widget={makeWidget("w1", "now-playing")}
        media={SAMPLE_MEDIA}
        pulse={SAMPLE_PULSE}
        activeSceneId="drift"
        onSelectScene={noop}
        onControlMedia={noop}
      />,
    );
    const oneWidgetMs = performance.now() - t1Start;
    const oneWidgetTimers = intervalsCreated;
    const oneWidgetRaf = rafScheduled;
    cleanup();

    // 2. Six widgets active (now-playing, ambient-clock, weather, calendar-agenda, system-hud, battery)
    intervalsCreated = 0;
    rafScheduled = 0;
    const sixKinds: WidgetConfig["kind"][] = [
      "now-playing",
      "ambient-clock",
      "weather",
      "calendar-agenda",
      "system-hud",
      "battery",
    ];
    const t6Start = performance.now();
    for (const k of sixKinds) {
      render(
        <WidgetRenderer
          widget={makeWidget(`w-${k}`, k)}
          media={SAMPLE_MEDIA}
          pulse={SAMPLE_PULSE}
          activeSceneId="drift"
          onSelectScene={noop}
          onControlMedia={noop}
        />,
      );
    }
    const sixWidgetsMs = performance.now() - t6Start;
    const sixWidgetsTimers = intervalsCreated;
    const sixWidgetsRaf = rafScheduled;
    cleanup();

    // 3. Six widgets suspended / minimized
    intervalsCreated = 0;
    rafScheduled = 0;
    const tSuspStart = performance.now();
    for (const k of sixKinds) {
      render(
        <WidgetRenderer
          widget={makeWidget(`ws-${k}`, k)}
          media={SAMPLE_MEDIA}
          pulse={SAMPLE_PULSE}
          activeSceneId="drift"
          onSelectScene={noop}
          onControlMedia={noop}
          suspended={true}
        />,
      );
    }
    const suspendedWidgetsMs = performance.now() - tSuspStart;
    const suspendedTimers = intervalsCreated;
    const suspendedRaf = rafScheduled;
    cleanup();

    // 4. Audio spectrum / waveform widget active vs suspended
    intervalsCreated = 0;
    rafScheduled = 0;
    render(
      <WidgetRenderer
        widget={makeWidget("w-audio", "audio-waveform")}
        media={SAMPLE_MEDIA}
        pulse={SAMPLE_PULSE}
        activeSceneId="pulse"
        onSelectScene={noop}
        onControlMedia={noop}
      />,
    );
    const audioActiveRaf = rafScheduled;
    cleanup();

    // 5. LyricsStage active vs suspended
    rafScheduled = 0;
    const tLyricsStart = performance.now();
    render(
      <LyricsStage
        parsed={SAMPLE_PARSED_LYRICS}
        motionPreset="fluid-focus"
        clockAnchor={{ baseMs: 15000, capturedAtMs: performance.now(), playing: true, playbackRate: 1, trackKey: "m83:midnight-city" }}
        getPlaybackMs={() => 15000}
        blurDepth={true}
        wordSweep={true}
        beatReactive={true}
        motionIntensity={1}
        sizeScale="stage"
        alignment="center"
        reducedMotion={false}
      />,
    );
    const lyricsActiveMs = performance.now() - tLyricsStart;
    const lyricsActiveRaf = rafScheduled;
    cleanup();

    rafScheduled = 0;
    render(
      <LyricsStage
        parsed={SAMPLE_PARSED_LYRICS}
        motionPreset="fluid-focus"
        clockAnchor={{ baseMs: 15000, capturedAtMs: performance.now(), playing: true, playbackRate: 1, trackKey: "m83:midnight-city" }}
        getPlaybackMs={() => 15000}
        blurDepth={true}
        wordSweep={true}
        beatReactive={true}
        motionIntensity={1}
        sizeScale="stage"
        alignment="center"
        reducedMotion={false}
        suspended={true}
      />,
    );
    const lyricsSuspendedRaf = rafScheduled;
    cleanup();

    const mem = process.memoryUsage();
    const report = {
      oneWidget: { ms: Number(oneWidgetMs.toFixed(2)), timers: oneWidgetTimers, raf: oneWidgetRaf },
      sixWidgets: { ms: Number(sixWidgetsMs.toFixed(2)), timers: sixWidgetsTimers, raf: sixWidgetsRaf },
      sixWidgetsSuspended: {
        ms: Number(suspendedWidgetsMs.toFixed(2)),
        timers: suspendedTimers,
        raf: suspendedRaf,
      },
      audioActiveRaf,
      lyricsActive: { ms: Number(lyricsActiveMs.toFixed(2)), raf: lyricsActiveRaf },
      lyricsSuspendedRaf,
      heapUsedMb: Number((mem.heapUsed / (1024 * 1024)).toFixed(2)),
      rssMb: Number((mem.rss / (1024 * 1024)).toFixed(2)),
    };

    console.info("ATMOS_PERF_BENCHMARK=" + JSON.stringify(report));

    expect(report.oneWidget.ms).toBeGreaterThanOrEqual(0);
    expect(report.sixWidgets.ms).toBeGreaterThanOrEqual(0);
  }, 15_000);
});
