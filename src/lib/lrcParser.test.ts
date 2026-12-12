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

  it("preserves explicit word-end timestamps and strips timing tags from visible lyrics", () => {
    const sample = "[01:02.80]<01:02.80>hold<end:01:03.10> <01:03.10>on<end:01:03.50>[line-end:01:03.60]";
    const parsed = parseLrcContent(sample);

    expect(parsed.synced).toBe(true);
    expect(parsed.hasWordTiming).toBe(true);
    expect(parsed.lines).toHaveLength(1);
    expect(parsed.lines[0]?.text).toBe("hold on");
    expect(parsed.lines[0]?.words[0]?.startMs).toBe(62_800);
    expect(parsed.lines[0]?.words[0]?.endMs).toBe(63_100);
    expect(parsed.lines[0]?.words[1]?.startMs).toBe(63_100);
    expect(parsed.lines[0]?.words[1]?.endMs).toBe(63_500);
    expect(parsed.lines[0]?.text).not.toContain("<end:");
    expect(parsed.lines[0]?.text).not.toContain("[line-end:");
    expect(stripLrcTimestamps(sample)).toEqual(["hold on"]);
  });

  it("keeps line-only timing as one line-level unit instead of guessing word boundaries", () => {
    const sample = "[01:02.80]I might<end:01:02.860>[line-end:01:02.860]";
    const parsed = parseLrcContent(sample);

    expect(parsed.lines[0]?.text).toBe("I might");
    expect(parsed.hasWordTiming).toBe(false);
    expect(parsed.lines[0]?.words).toHaveLength(1);
    expect(parsed.lines[0]?.words[0]?.text).toBe("I might");
    expect(parsed.lines[0]?.words[0]?.explicitTiming).toBe(false);
    expect(stripLrcTimestamps(sample)).toEqual(["I might"]);
  });

  it("keeps unsynced text line-level rather than fabricating per-word timing", () => {
    const plain = parseLrcContent("こんにちは世界\n次の歌詞");
    expect(plain.synced).toBe(false);
    expect(plain.lines[0]?.words).toHaveLength(1);
    expect(plain.lines[0]?.words[0]?.text).toBe("こんにちは世界");
    expect(plain.lines[0]?.words[0]?.explicitTiming).toBe(false);
    expect(evaluateLyricsAtTime(plain, 4100).activeIndex).toBe(1);
  });

  it("falls back cleanly for unsynced plain lyrics and supports timestamp helpers", () => {
    const plain = `Line one here\nLine two here`;
    const parsed = parseLrcContent(plain);
    expect(parsed.synced).toBe(false);
    expect(parsed.lines).toHaveLength(2);
    expect(formatLrcTimestamp(65_430)).toBe("[01:05.43]");
    expect(stripLrcTimestamps("[00:12.00]<00:12.00>Sing along")).toEqual(["Sing along"]);
  });
});
