import { describe, expect, it } from "vitest";
import { inferLivingClockMotif } from "./AtmosLivingClock";

describe("Atmos Living Clock theme selection", () => {
  it("chooses an original city-swing scene for city and swinging references", () => {
    expect(inferLivingClockMotif("Spider-Verse", "Various Artists")).toBe("city-swing");
  });

  it("chooses an abstract cinematic skyline for superhero soundtracks", () => {
    expect(inferLivingClockMotif("Avengers: Main Theme", "Film Score")).toBe("heroic-skyline");
  });

  it("chooses a generic performance scene for dance and hip-hop music", () => {
    expect(inferLivingClockMotif("After Hours", "The Weeknd")).toBe("stage-pulse");
    expect(inferLivingClockMotif("Dance Again", "DJ Example")).toBe("stage-pulse");
  });

  it("falls back to an abstract dreamscape when there is no matching theme cue", () => {
    expect(inferLivingClockMotif("Blue in Green", "Jazz Quartet")).toBe("dreamscape");
  });
});
