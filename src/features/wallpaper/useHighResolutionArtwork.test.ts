import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MediaState } from "@/types/contracts";
import type * as HighResolutionArtworkModule from "./highResolutionArtwork";

const { resolveArtworkMock } = vi.hoisted(() => ({
  resolveArtworkMock: vi.fn(),
}));

vi.mock("./highResolutionArtwork", async (importOriginal) => {
  const actual = await importOriginal<typeof HighResolutionArtworkModule>();
  return {
    ...actual,
    resolveHighResolutionArtwork: resolveArtworkMock,
  };
});

import { useHighResolutionArtwork } from "./useHighResolutionArtwork";

function createMedia(artist: string, album: string, artworkDataUrl: string): MediaState {
  return {
    availability: "available",
    statusMessage: null,
    activeSession: {
      sessionId: artist + "::" + album,
      appId: "test-player",
      title: "Test track",
      artist,
      album,
      playbackStatus: "playing",
      isCurrent: true,
    },
    sessions: [],
    artworkDataUrl,
    positionSecs: 0,
    durationSecs: 180,
    capabilities: {
      canPlay: true,
      canPause: true,
      canNext: true,
      canPrevious: true,
    },
  };
}

describe("useHighResolutionArtwork", () => {
  beforeEach(() => {
    resolveArtworkMock.mockReset();
  });

  it("returns the original artwork immediately and keeps it when resolution fails", async () => {
    const original = "data:image/png;base64,original";
    resolveArtworkMock.mockResolvedValue(null);

    const { result } = renderHook(() =>
      useHighResolutionArtwork(createMedia("Coldplay", "Parachutes", original)),
    );

    expect(result.current).toBe(original);
    await waitFor(() => expect(resolveArtworkMock).toHaveBeenCalledTimes(1));
    expect(result.current).toBe(original);
  });

  it("uses the resolved high-resolution artwork when an exact lookup succeeds", async () => {
    const original = "data:image/png;base64,original";
    const highResolution = "data:image/jpeg;base64,high-resolution";
    resolveArtworkMock.mockResolvedValue(highResolution);

    const { result } = renderHook(() =>
      useHighResolutionArtwork(createMedia("Coldplay", "Parachutes", original)),
    );

    await waitFor(() => expect(result.current).toBe(highResolution));
  });

  it("ignores a late artwork response after the active album changes", async () => {
    const firstOriginal = "data:image/png;base64,first";
    const secondOriginal = "data:image/png;base64,second";
    let resolveFirst: ((value: string | null) => void) | undefined;

    resolveArtworkMock
      .mockImplementationOnce(
        () =>
          new Promise<string | null>((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockResolvedValueOnce(null);

    const { result, rerender } = renderHook(
      ({ media }: { media: MediaState }) => useHighResolutionArtwork(media),
      { initialProps: { media: createMedia("Artist One", "Album One", firstOriginal) } },
    );

    await waitFor(() => expect(resolveArtworkMock).toHaveBeenCalledTimes(1));
    rerender({ media: createMedia("Artist Two", "Album Two", secondOriginal) });
    await waitFor(() => expect(resolveArtworkMock).toHaveBeenCalledTimes(2));

    act(() => {
      resolveFirst?.("data:image/png;base64,stale");
    });

    expect(result.current).toBe(secondOriginal);
  });

  it("does not query a provider until both artist and album metadata are available", () => {
    const media = createMedia("Coldplay", "", "data:image/png;base64,original");

    const { result } = renderHook(() => useHighResolutionArtwork(media));

    expect(result.current).toBe(media.artworkDataUrl);
    expect(resolveArtworkMock).not.toHaveBeenCalled();
  });
});
