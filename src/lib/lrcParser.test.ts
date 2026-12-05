import { describe, expect, it } from "vitest";
import {
  evaluateLyricsAtTime,
  formatLrcTimestamp,
  parseLrcContent,
  stripLrcTimestamps,
} from "./lrcParser";

describe("lrcParser", () => {
  it("parses standard LRC with metadata, offset, multi-tags, and bilingual translations", () => {
    const sample = `
[ti:Starlight]
[ar:Atmos Demo]
[offset:250]
[00:10.00][00:40.00]Drift through the midnight air
[00:10.00]Flottant dans l'air de minuit
[00:16.50]Light catches quiet glass
`;
    const parsed = parseLrcContent(sample);
    expect(parsed.synced).toBe(true);
    expect(parsed.title).toBe("Starlight");
    expect(parsed.artist).toBe("Atmos Demo");
    expect(parsed.offsetMs).toBe(250);
    expect(parsed.lines).toHaveLength(3);
    expect(parsed.lines[0]?.translation).toBe("Flottant dans l'air de minuit");
    expect(parsed.lines[2]?.startMs).toBe(40_000);

    const at11s = evaluateLyricsAtTime(parsed, 11_000);
    expect(at11s.activeIndex).toBe(0);
    expect(at11s.lineProgress).toBeGreaterThan(0.1);
  });

  it("parses enhanced word-by-word LRC timestamps accurately", () => {
    const enhanced = `[00:05.00]<00:05.00>Hello <00:05.50>world <00:06.10>today`;
    const parsed = parseLrcContent(enhanced);
    expect(parsed.hasWordTiming).toBe(true);
    expect(parsed.lines[0]?.words).toHaveLength(3);
    expect(parsed.lines[0]?.words[1]?.startMs).toBe(5500);
    expect(parsed.lines[0]?.words[1]?.explicitTiming).toBe(true);
  });

  it("preserves explicit word end timestamps without inventing timing", () => {
    const parsed = parseLrcContent(
      "[00:01.200]<00:01.200>Hello <end:00:01.900><00:01.900>world<end:00:02.800>",
    );
    expect(parsed.hasWordTiming).toBe(true);
    expect(parsed.lines[0]?.words[0]?.startMs).toBe(1200);
    expect(parsed.lines[0]?.words[0]?.endMs).toBe(1900);
    expect(parsed.lines[0]?.words[0]?.explicitEndTiming).toBe(true);
    expect(parsed.lines[0]?.words[1]?.startMs).toBe(1900);
    expect(parsed.lines[0]?.words[1]?.endMs).toBe(2800);
    expect(parsed.lines[0]?.endMs).toBe(2800);
  });

  it("preserves explicit line end timestamps for line-synced lyrics", () => {
    const parsed = parseLrcContent("[00:05.200]दिल से रे[line-end:00:06.500]");
    expect(parsed.synced).toBe(true);
    expect(parsed.hasWordTiming).toBe(false);
    expect(parsed.lines[0]?.startMs).toBe(5200);
    expect(parsed.lines[0]?.endMs).toBe(6500);
    expect(parsed.lines[0]?.explicitEndTiming).toBe(true);
  });

  it("keeps line-timed lyrics as one unit when no per-word timestamps are provided", () => {
    const parsed = parseLrcContent("[00:05.00]दिल से रे, दिल से रे\n[00:08.00]夜に駆ける");
    expect(parsed.synced).toBe(true);
    expect(parsed.hasWordTiming).toBe(false);
    expect(parsed.lines[0]?.words).toHaveLength(1);
    expect(parsed.lines[0]?.words[0]?.text).toBe("दिल से रे, दिल से रे");
    expect(parsed.lines[0]?.words[0]?.startMs).toBe(5000);
    expect(parsed.lines[1]?.words[0]?.text).toBe("夜に駆ける");
  });

  it("preserves exact word timing for Hindi, Arabic and Japanese enhanced lyrics", () => {
    const multilingual = [
      "[00:05.000]<00:05.000>दिल <00:05.420>से<end:00:06.100>",
      "[00:06.200]<00:06.200>نور <00:06.640>عيني<end:00:07.200>",
      "[00:07.300]<00:07.300>夜に <00:07.760>駆ける<end:00:08.400>",
    ].join("\n");
    const parsed = parseLrcContent(multilingual);

    expect(parsed.synced).toBe(true);
    expect(parsed.hasWordTiming).toBe(true);
    expect(parsed.lines[0]?.words[1]?.startMs).toBe(5420);
    expect(parsed.lines[1]?.words[1]?.startMs).toBe(6640);
    expect(parsed.lines[2]?.words[1]?.startMs).toBe(7760);
    expect(evaluateLyricsAtTime(parsed, 6_700).activeIndex).toBe(1);
    expect(parsed.lines[1]?.endMs).toBe(7200);
  });

  it("falls back cleanly for unsynced plain lyrics and supports timestamp helpers", () => {
    const plain = `Line one here\nLine two here`;
    const parsed = parseLrcContent(plain);
    expect(parsed.synced).toBe(false);
    expect(parsed.lines).toHaveLength(2);
    expect(formatLrcTimestamp(65_430)).toBe("[01:05.43]");
    expect(stripLrcTimestamps("[00:12.00]<00:12.00>Sing along")).toEqual(["Sing along"]);
    expect(stripLrcTimestamps("[00:12.00]Sing along[line-end:00:14.300]")).toEqual([
      "Sing along",
    ]);
  });
});
