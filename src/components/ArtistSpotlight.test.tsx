import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ArtistSpotlight } from "@/components/ArtistSpotlight";
import type { MediaSessionInfo } from "@/types/contracts";

const TRACK_A: MediaSessionInfo = {
  sessionId: "spotify",
  appId: "Spotify.exe",
  title: "Blinding Lights",
  artist: "The Weeknd",
  album: "After Hours",
  playbackStatus: "playing",
  isCurrent: true,
};

const TRACK_A_PAUSED: MediaSessionInfo = {
  ...TRACK_A,
  playbackStatus: "paused",
};

describe("ArtistSpotlight", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("shows Artist Intro, transitions to Now Playing, and dismisses cleanly", async () => {
    render(
      <ArtistSpotlight
        session={TRACK_A}
        artworkDataUrl={null}
        durationSecs={5}
        allowOnlineLookup={false}
        reducedMotion={true}
      />,
    );

    await act(async () => {
      vi.advanceTimersByTime(20);
      await Promise.resolve();
    });
    expect(screen.getByText("Artist Spotlight")).toBeInTheDocument();
    expect(screen.getByText("The Weeknd")).toBeInTheDocument();

    // After 58% of 5000ms (2900ms) + exit transition, transitions into Now Playing
    await act(async () => {
      vi.advanceTimersByTime(3200);
      await Promise.resolve();
    });
    expect(screen.getByText("Now Playing")).toBeInTheDocument();
    expect(screen.getByText("Blinding Lights")).toBeInTheDocument();

    // After 5000ms total, exits cleanly
    await act(async () => {
      vi.advanceTimersByTime(2200);
      await Promise.resolve();
    });
    expect(screen.queryByText("Now Playing")).not.toBeInTheDocument();
  });

  it("does not restart on pause/resume or duplicate track events, but replays on replayNonce", () => {
    const { rerender } = render(
      <ArtistSpotlight
        session={TRACK_A}
        artworkDataUrl={null}
        durationSecs={4}
        allowOnlineLookup={false}
        replayNonce={0}
      />,
    );

    act(() => {
      vi.advanceTimersByTime(4200);
    });
    expect(screen.queryByText("Artist Spotlight")).not.toBeInTheDocument();

    // Pause/resume on the same track must NOT re-trigger intro
    rerender(
      <ArtistSpotlight
        session={TRACK_A_PAUSED}
        artworkDataUrl={null}
        durationSecs={4}
        allowOnlineLookup={false}
        replayNonce={0}
      />,
    );
    act(() => {
      vi.advanceTimersByTime(50);
    });
    expect(screen.queryByText("Artist Spotlight")).not.toBeInTheDocument();

    // Explicit replay triggers intro again
    rerender(
      <ArtistSpotlight
        session={TRACK_A}
        artworkDataUrl={null}
        durationSecs={4}
        allowOnlineLookup={false}
        replayNonce={1}
      />,
    );
    act(() => {
      vi.advanceTimersByTime(50);
    });
    expect(screen.getByText("Artist Spotlight")).toBeInTheDocument();
  });

  it("aligns to left or right side, shows track/album info when offline, and caps duration at 6 seconds", async () => {
    const { container } = render(
      <ArtistSpotlight
        session={TRACK_A}
        artworkDataUrl={null}
        durationSecs={12}
        allowOnlineLookup={false}
        reducedMotion
        side="right"
      />,
    );

    await act(async () => {
      vi.advanceTimersByTime(20);
      await Promise.resolve();
    });

    const panel = container.firstElementChild as HTMLElement;
    expect(panel.className).toContain("right-10");
    expect(screen.getByText(/From After Hours/i)).toBeInTheDocument();

    // Even when durationSecs=12 is passed, hard 6s cap transitions at 3480ms and dismisses by 6000ms
    await act(async () => {
      vi.advanceTimersByTime(3550);
      await Promise.resolve();
    });
    expect(screen.getByText("Now Playing")).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(2550);
      await Promise.resolve();
    });
    expect(screen.queryByText("Artist Spotlight")).not.toBeInTheDocument();
    expect(screen.queryByText("Now Playing")).not.toBeInTheDocument();
  });
});
