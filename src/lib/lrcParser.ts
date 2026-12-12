export interface LyricWord {
  text: string;
  startMs: number;
  endMs: number;
  explicitTiming: boolean;
}

export interface LyricLine {
  id: string;
  startMs: number;
  endMs: number;
  text: string;
  translation: string | null;
  words: LyricWord[];
}

export interface ParsedLyrics {
  synced: boolean;
  hasWordTiming: boolean;
  offsetMs: number;
  title: string | null;
  artist: string | null;
  lines: LyricLine[];
}

const LINE_TAG_RE = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
const WORD_TAG_RE = /<(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?>/g;
const WORD_END_TAG_RE = /<end:(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?>/gi;
const LINE_END_TAG_RE = /\[line-end:\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?\]/gi;
const META_TAG_RE = /^\[(ti|ar|al|by|offset):([^\]]*)\]$/i;

function parseTimestampMs(minStr: string, secStr: string, fracStr?: string): number {
  const minutes = Number.parseInt(minStr, 10) || 0;
  const seconds = Number.parseInt(secStr, 10) || 0;
  let millis = 0;
  if (fracStr) {
    if (fracStr.length === 1) millis = Number.parseInt(fracStr, 10) * 100;
    else if (fracStr.length === 2) millis = Number.parseInt(fracStr, 10) * 10;
    else millis = Number.parseInt(fracStr.slice(0, 3), 10);
  }
  return minutes * 60_000 + seconds * 1000 + millis;
}

function parseEnhancedWords(rawBody: string): { cleanText: string; words: LyricWord[] } | null {
  WORD_TAG_RE.lastIndex = 0;
  if (!WORD_TAG_RE.test(rawBody)) return null;

  WORD_TAG_RE.lastIndex = 0;
  const segments: Array<{ startMs: number; endMs: number | null; text: string; order: number }> = [];
  let match: RegExpExecArray | null;
  let lastIndex = 0;
  let pendingStartMs: number | null = null;
  let order = 0;

  const pushSegment = (rawSegment: string) => {
    if (pendingStartMs === null) return;
    let text = rawSegment;
    let endMs: number | null = null;
    WORD_END_TAG_RE.lastIndex = 0;
    const endMatch = WORD_END_TAG_RE.exec(rawSegment);
    if (endMatch) {
      text = rawSegment.slice(0, endMatch.index) + rawSegment.slice(endMatch.index + endMatch[0].length);
      endMs = parseTimestampMs(endMatch[1] ?? "0", endMatch[2] ?? "0", endMatch[3]);
    }
    if (text.length > 0 && text.trim().length > 0) {
      segments.push({ startMs: pendingStartMs, endMs, text, order: order++ });
    }
  };

  while ((match = WORD_TAG_RE.exec(rawBody)) !== null) {
    pushSegment(rawBody.slice(lastIndex, match.index));
    pendingStartMs = parseTimestampMs(match[1] ?? "0", match[2] ?? "0", match[3]);
    lastIndex = match.index + match[0].length;
  }
  pushSegment(rawBody.slice(lastIndex));

  if (segments.length === 0) return null;

  // Providers occasionally emit out-of-order word markers. Sort them, then clamp
  // every end to the next marker so highlights cannot spill into the next word.
  segments.sort((a, b) => a.startMs - b.startMs || a.order - b.order);
  const words: LyricWord[] = segments.map((seg, idx) => {
    const nextStart = segments[idx + 1]?.startMs;
    const inferredEnd = nextStart ?? seg.startMs + Math.max(260, seg.text.trim().length * 95);
    const preferredEnd = seg.endMs ?? inferredEnd;
    const clampedEnd = nextStart !== undefined && nextStart > seg.startMs
      ? Math.min(preferredEnd, nextStart)
      : preferredEnd;
    return {
      text: seg.text,
      startMs: Math.max(0, seg.startMs),
      endMs: Math.max(seg.startMs + 80, clampedEnd),
      explicitTiming: true,
    };
  });

  return {
    cleanText: segments.map((segment) => segment.text).join("").trim(),
    words,
  };
}

function segmentLyricWords(text: string): string[] {
  // Intl.Segmenter handles scripts without whitespace word boundaries (for
  // example Japanese, Chinese and Thai) instead of treating an entire line
  // as one enormous "word".
  if (typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
    const segments = new Intl.Segmenter(undefined, { granularity: "word" }).segment(text);
    const tokens: string[] = [];

    for (const part of segments) {
      if (part.isWordLike) {
        tokens.push(part.segment);
      } else if (/^\s+$/u.test(part.segment)) {
        if (tokens.length > 0) {
          tokens[tokens.length - 1] += part.segment;
        }
      } else if (tokens.length > 0) {
        // Attach punctuation to the preceding spoken token.
        tokens[tokens.length - 1] += part.segment;
      } else {
        tokens.push(part.segment);
      }
    }

    return tokens.filter((token) => token.trim().length > 0);
  }

  // Older WebView fallback: preserve whitespace-separated words.
  return text.split(/(\s+)/).filter((token) => token.length > 0);
}

function buildEstimatedWords(text: string, startMs: number, endMs: number): LyricWord[] {
  const cleanText = text.trim();
  if (!cleanText) return [];

  // Line-only LRC has no evidence for word boundaries. Treat the full line as
  // one timed unit instead of inventing word timings from character count.
  // This keeps karaoke/Star Nodes from running ahead or trailing behind.
  const safeStart = Math.max(0, Math.round(startMs));
  return [{
    text: cleanText,
    startMs: safeStart,
    endMs: Math.max(safeStart + 80, Math.round(endMs)),
    explicitTiming: false,
  }];
}

export function parseLrcContent(rawLrc: string): ParsedLyrics {
  const linesRaw = rawLrc.replace(/\r\n/g, "\n").split("\n");
  let offsetMs = 0;
  let title: string | null = null;
  let artist: string | null = null;
  let hasWordTiming = false;

  const timedEntries: Array<{
    startMs: number;
    text: string;
    explicitWords: LyricWord[] | null;
  }> = [];
  const plainLines: string[] = [];

  for (const rawLine of linesRaw) {
    const line = rawLine.replace(LINE_END_TAG_RE, "").trim();
    if (!line) continue;

    const meta = META_TAG_RE.exec(line);
    if (meta) {
      const key = meta[1]?.toLowerCase();
      const val = meta[2]?.trim() ?? "";
      if (key === "offset") offsetMs = Number.parseInt(val, 10) || 0;
      else if (key === "ti" && val) title = val;
      else if (key === "ar" && val) artist = val;
      continue;
    }

    LINE_TAG_RE.lastIndex = 0;
    const timestamps: number[] = [];
    let match: RegExpExecArray | null;
    let bodyStartIndex = 0;

    while ((match = LINE_TAG_RE.exec(line)) !== null) {
      if (match.index > bodyStartIndex && line.slice(bodyStartIndex, match.index).trim().length > 0) {
        break;
      }
      timestamps.push(parseTimestampMs(match[1] ?? "0", match[2] ?? "0", match[3]));
      bodyStartIndex = match.index + match[0].length;
    }

    if (timestamps.length === 0) {
      plainLines.push(line.replace(WORD_END_TAG_RE, "").trim());
      continue;
    }

    const rawBody = line.slice(bodyStartIndex).trim();
    // Keep word-end annotations until the enhanced parser has consumed them.
    // They are timing metadata and are never surfaced as lyric text.
    const enhanced = parseEnhancedWords(rawBody);
    const cleanText = enhanced
      ? enhanced.cleanText
      : rawBody.replace(WORD_TAG_RE, "").replace(WORD_END_TAG_RE, "").trim();
    if (enhanced) {
      hasWordTiming = true;
    }

    if (!cleanText) {
      // Keep instrumental/interlude break marker if followed later by verses
      for (const ts of timestamps) {
        timedEntries.push({ startMs: ts, text: "", explicitWords: null });
      }
      continue;
    }

    for (const ts of timestamps) {
      timedEntries.push({
        startMs: ts,
        text: cleanText,
        explicitWords: enhanced ? enhanced.words : null,
      });
    }
  }

  if (timedEntries.length === 0) {
    return {
      synced: false,
      hasWordTiming: false,
      offsetMs,
      title,
      artist,
      lines: plainLines.map((text, idx) => ({
        id: `plain-${idx}`,
        startMs: idx * 4000,
        endMs: (idx + 1) * 4000,
        text,
        translation: null,
        words: buildEstimatedWords(text, idx * 4000, (idx + 1) * 4000),
      })),
    };
  }

  timedEntries.sort((a, b) => a.startMs - b.startMs);

  // Merge consecutive lines with matching timestamps into primary + translation pairs
  const grouped: LyricLine[] = [];
  for (let i = 0; i < timedEntries.length; i += 1) {
    const entry = timedEntries[i]!;
    const prev = grouped[grouped.length - 1];
    if (prev && Math.abs(entry.startMs - prev.startMs) <= 25 && entry.text && prev.text && !prev.translation) {
      prev.translation = entry.text;
      continue;
    }
    grouped.push({
      id: `lrc-${grouped.length}-${entry.startMs}`,
      startMs: entry.startMs,
      endMs: entry.startMs + 4500,
      text: entry.text,
      translation: null,
      words: entry.explicitWords ?? [],
    });
  }

  // Strip trailing empty interlude markers and compute exact line durations & word sweeps
  const nonEmpty = grouped.filter((l, idx) => l.text.length > 0 || idx < grouped.length - 1);

  for (let i = 0; i < nonEmpty.length; i += 1) {
    const current = nonEmpty[i]!;
    const next = nonEmpty[i + 1];
    const maxLeadMs = current.startMs + Math.min(7500, Math.max(1800, current.text.length * 85));
    current.endMs = next ? Math.min(next.startMs, maxLeadMs) : maxLeadMs;
    if (current.endMs <= current.startMs) {
      current.endMs = current.startMs + 1500;
    }
    if (current.words.length === 0 && current.text.length > 0) {
      current.words = buildEstimatedWords(current.text, current.startMs, current.endMs);
    }
  }

  return {
    synced: true,
    hasWordTiming,
    offsetMs,
    title,
    artist,
    lines: nonEmpty.filter((l) => l.text.length > 0),
  };
}

export interface ActiveLyricState {
  activeIndex: number;
  lineProgress: number;
  inInterlude: boolean;
  interludeProgress: number;
}

export function evaluateLyricsAtTime(parsed: ParsedLyrics, playbackMs: number): ActiveLyricState {
  // Unsynced text receives line-level fallback timestamps. Line-only LRC is
  // also kept line-level: we never fabricate individual word boundaries from
  // character counts when the source does not provide word timestamps.
  if (parsed.lines.length === 0) {
    return { activeIndex: -1, lineProgress: 0, inInterlude: false, interludeProgress: 0 };
  }

  const adjustedMs = playbackMs + parsed.offsetMs;
  const first = parsed.lines[0]!;

  if (adjustedMs < first.startMs) {
    const preGap = first.startMs > 2500 && adjustedMs > 0;
    return {
      activeIndex: -1,
      lineProgress: 0,
      inInterlude: preGap,
      interludeProgress: preGap ? Math.min(1, Math.max(0, adjustedMs / first.startMs)) : 0,
    };
  }

  let activeIdx = 0;
  for (let i = 0; i < parsed.lines.length; i += 1) {
    if (parsed.lines[i]!.startMs <= adjustedMs) {
      activeIdx = i;
    } else {
      break;
    }
  }

  const current = parsed.lines[activeIdx]!;
  const next = parsed.lines[activeIdx + 1];
  const lineSpan = Math.max(300, current.endMs - current.startMs);
  const lineProgress = Math.max(0, Math.min(1, (adjustedMs - current.startMs) / lineSpan));

  let inInterlude = false;
  let interludeProgress = 0;
  if (next && adjustedMs > current.endMs && next.startMs - current.endMs >= 3500) {
    inInterlude = true;
    interludeProgress = Math.max(
      0,
      Math.min(1, (adjustedMs - current.endMs) / (next.startMs - current.endMs)),
    );
  }

  return { activeIndex: activeIdx, lineProgress, inInterlude, interludeProgress };
}

export function formatLrcTimestamp(ms: number): string {
  const clamped = Math.max(0, Math.round(ms));
  const mins = Math.floor(clamped / 60_000);
  const secs = Math.floor((clamped % 60_000) / 1000);
  const hundredths = Math.floor((clamped % 1000) / 10);
  return `[${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(hundredths).padStart(2, "0")}]`;
}

export function stripLrcTimestamps(raw: string): string[] {
  return raw
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) =>
      line
        .replace(LINE_TAG_RE, "")
        .replace(WORD_TAG_RE, "")
        .replace(WORD_END_TAG_RE, "")
        .replace(LINE_END_TAG_RE, "")
        .trim(),
    )
    .filter((line) => line.length > 0 && !META_TAG_RE.test(line));
}
