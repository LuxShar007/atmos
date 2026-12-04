import type { LyricLine, LyricWord } from "@/lib/lrcParser";

type SegmentEntry = { segment: string; isWordLike?: boolean };
type SegmenterLike = { segment(input: string): Iterable<SegmentEntry> };
type SegmenterConstructor = new (
  locales?: string | string[],
  options?: { granularity: "word" | "grapheme" },
) => SegmenterLike;

function createSegmenter(granularity: "word" | "grapheme"): SegmenterLike | null {
  const Segmenter = (Intl as unknown as { Segmenter?: SegmenterConstructor }).Segmenter;
  return Segmenter ? new Segmenter(undefined, { granularity }) : null;
}

function splitVisualTokens(text: string): string[] {
  const wordSegmenter = createSegmenter("word");
  if (wordSegmenter) {
    const tokens: string[] = [];
    let current = "";

    for (const entry of wordSegmenter.segment(text)) {
      if (entry.isWordLike) {
        if (current) tokens.push(current);
        current = entry.segment;
      } else if (current) {
        // Keep punctuation and following whitespace attached to the spoken word.
        current += entry.segment;
      } else {
        current = entry.segment;
      }
    }
    if (current) tokens.push(current);

    const spoken = tokens.filter((token) => /[\p{L}\p{N}]/u.test(token));
    if (spoken.length > 1) return tokens.filter((token) => token.trim().length > 0);
  }

  const whitespaceTokens = text.match(/\S+(?:\s+|$)/gu) ?? [];
  if (whitespaceTokens.length > 1) return whitespaceTokens;

  // Unspaced CJK/Thai scripts need grapheme fallback when ICU cannot segment
  // the text into words. Do not split a single Latin word into individual letters.
  const needsGraphemeFallback =
    !/\\s/u.test(text) &&
    /[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Hangul}\\p{Script=Thai}]/u.test(text);
  if (!needsGraphemeFallback) return [text];

  const graphemeSegmenter = createSegmenter("grapheme");
  if (graphemeSegmenter) {
    const graphemes = Array.from(graphemeSegmenter.segment(text), (entry) => entry.segment);
    if (graphemes.length > 1) return graphemes;
  }

  const codePoints = Array.from(text);
  return codePoints.length > 1 ? codePoints : [text];
}

/**
 * Returns the words used by the Fisheye visual only.
 *
 * Enhanced LRC word timestamps are preserved exactly. For ordinary line-timed
 * LRC, the parser stores the whole lyric line as one untimed word; split that
 * display text into visual tokens and distribute a visual-only cursor across
 * the line. These estimates are never written back to parsed lyrics or
 * presented as provider-supplied word timing.
 */
export function getFisheyeVisualWords(line: LyricLine): LyricWord[] {
  if (line.words.length > 1 || line.words.some((word) => word.explicitTiming)) {
    return line.words;
  }

  const tokens = splitVisualTokens(line.text).filter((token) => token.length > 0);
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
