import { describe, expect, it } from "vitest";
import { extractSpotifyTrackId } from "./spotify";

describe("extractSpotifyTrackId", () => {
  it("accepts a Spotify track share URL", () => {
    expect(
      extractSpotifyTrackId("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=example"),
    ).toBe("4uLU6hMCjMI75M1A2tKUQC");
  });

  it("accepts a Spotify embed track URL", () => {
    expect(
      extractSpotifyTrackId("https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC"),
    ).toBe("4uLU6hMCjMI75M1A2tKUQC");
  });

  it("rejects non-track and untrusted URLs", () => {
    expect(extractSpotifyTrackId("https://open.spotify.com/album/4uLU6hMCjMI75M1A2tKUQC")).toBeNull();
    expect(extractSpotifyTrackId("https://evil.example/track/4uLU6hMCjMI75M1A2tKUQC")).toBeNull();
    expect(extractSpotifyTrackId("http://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC")).toBeNull();
  });
});
