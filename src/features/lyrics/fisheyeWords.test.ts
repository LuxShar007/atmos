import { describe, expect, it } from "vitest";
import { parseLrcContent } from "@/lib/lrcParser";
import { getFisheyeVisualWords } from "./fisheyeWords";

describe("Fisheye visual word timings", () => {
  it("splits ordinary line-timed LRC into visual words across the line duration", () => {
    const parsed = parseLrcContent(
      "[00:01.00]Under neon, lights fade away[line-end:00:05.00]",
    );
    const line = parsed.lines[0]!;
    expect(parsed.synced).toBe(true);
    expect(parsed.hasWordTiming).toBe(false);
    expect(line.words).toHaveLength(1);
    expect(line.words[0]?.text).toBe("Under neon, lights fade away");

    const words = getFisheyeVisualWords(line);
    expect(words.map((word) => word.text)).toEqual([
      "Under ",
      "neon, ",
      "lights ",
      "fade ",
      "away",
    ]);
    expect(words[0]?.startMs).toBe(1000);
    expect(words[words.length - 1]?.endMs).toBe(5000);
    expect(words.every((word) => word.endMs > word.startMs)).toBe(true);
    expect(words.every((word) => !word.explicitTiming)).toBe(true);
  });

  it("preserves enhanced LRC word timestamps without altering their values", () => {
    const parsed = parseLrcContent(
      "[00:01.00]<00:01.00>Under <00:01.70>neon, <00:02.40>lights<end:00:03.10>",
    );
    const line = parsed.lines[0]!;
    const words = getFisheyeVisualWords(line);

    expect(words).toBe(line.words);
    expect(words.map((word) => word.startMs)).toEqual([1000, 1700, 2400]);
    expect(words.every((word) => word.explicitTiming)).toBe(true);
  });

  it("falls back per line when enhanced and line-only timing are mixed in one track", () => {
    const parsed = parseLrcContent(
      [
        "[00:01.00]<00:01.00>First <00:01.50>timed<end:00:02.00>",
        "[00:03.00]Second line has no word tags[line-end:00:07.00]",
      ].join("\n"),
    );

    expect(getFisheyeVisualWords(parsed.lines[0]!)).toHaveLength(2);
    expect(getFisheyeVisualWords(parsed.lines[0]!)[0]?.startMs).toBe(1000);
    expect(getFisheyeVisualWords(parsed.lines[1]!).map((word) => word.text)).toEqual([
      "Second ",
      "line ",
      "has ",
      "no ",
      "word ",
      "tags",
    ]);
    expect(getFisheyeVisualWords(parsed.lines[1]!)[0]?.startMs).toBe(3000);
    expect(getFisheyeVisualWords(parsed.lines[1]!)[getFisheyeVisualWords(parsed.lines[1]!).length - 1]?.endMs).toBe(7000);
  });

  it("splits unspaced CJK text into multiple visual elements", () => {
    const parsed = parseLrcContent("[00:02.00]ありがとう世界");
    const line = parsed.lines[0]!;
    const words = getFisheyeVisualWords(line);

    expect(words.length).toBeGreaterThan(1);
    expect(words.map((word) => word.text).join("")).toBe("ありがとう世界");
    expect(words.every((word) => word.endMs > word.startMs)).toBe(true);
    expect(words.every((word) => !word.explicitTiming)).toBe(true);
  });

  it("handles a one-word lyric without producing invalid timing", () => {
    const parsed = parseLrcContent(
      "[00:02.00]ありがとう",
    );
    const words = getFisheyeVisualWords(parsed.lines[0]!);

    expect(words).toHaveLength(1);
    expect(words[0]?.text).toBe("ありがとう");
    expect(words[0]!.endMs).toBeGreaterThan(words[0]!.startMs);
  });
});
