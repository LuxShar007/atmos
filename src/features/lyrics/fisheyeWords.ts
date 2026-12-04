import type { LyricLine, LyricWord } from "@/lib/lrcParser";

/**
 * Returns the words used by the Fisheye visual only.
 *
 * Enhanced LRC word timestamps are preserved exactly. For ordinary line-timed
 * LRC, the parser stores the whole lyric line as one untimed word; split that
 * display text into words and distribute a visual-only cursor across the line.
 * These estimates are never written back to the parsed lyrics or presented as
 * provider-supplied word timing.
 */
export function getFisheyeVisualWords(line: LyricLine): LyricWord[] {
  if (line.words.length > 1 || line.words.some((word) => word.explicitTiming)) {
    return line.words;
  }

  const tokens = line.text.match(/\S+(?:\s+|$)/gu) ?? [];
  if (tokens.length <= 1) {
    return line.words.length > 0
      ? line.words
      : [{
          text: line.text,
          startMs: line.startMs,
          endMs: Math.max(line.startMs + 1, line.endMs),
          explicitTiming: false,
          explicitEndTiming: false,
        }];
  }

  const weights = tokens.map((token) => Math.max(1, [...token.trim()].length));
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  const duration = Math.max(100, line.endMs - line.startMs);
  let accumulatedWeight = 0;

  return tokens.map((text, index) => {
    const startMs = line.startMs + (duration * accumulatedWeight) / totalWeight;
    accumulatedWeight += weights[index]!;
    const endMs =
      index === tokens.length - 1
        ? line.startMs + duration
        : line.startMs + (duration * accumulatedWeight) / totalWeight;

    return {
      text,
      startMs: Math.round(startMs),
      endMs: Math.max(Math.round(startMs) + 1, Math.round(endMs)),
      explicitTiming: false,
      explicitEndTiming: false,
    };
  });
}
