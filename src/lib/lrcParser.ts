export interface LyricWord {
  text: string;
  startMs: number;
  endMs: number;
  explicitTiming: boolean;
  explicitEndTiming: boolean;
}

export interface LyricLine {
  id: string;
  startMs: number;
  endMs: number;
  explicitEndTiming: boolean;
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
const WORD_TAG_RE = /<(end:)?(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?>/g;
const META_TAG_RE = /^\[(ti|ar|al|by|offset):([^\]]*)\]$/i;
const LINE_END_TAG_RE = /\[line-end:(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;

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
  if (!WORD_TAG_RE.test(rawBody)) {
    return null;
  }

  WORD_TAG_RE.lastIndex = 0;
  const segments: Array<{
    startMs: number;
    text: string;
    endMs: number | null;
    explicitEndTiming: boolean;
  }> = [];
  let match: RegExpExecArray | null;
  let lastIndex = 0;
  let pendingStartMs: number | null = null;

  while ((match = WORD_TAG_RE.exec(rawBody)) !== null) {
    const preceding = rawBody.slice(lastIndex, match.index);
    const timestamp = parseTimestampMs(match[2] ?? "0", match[3] ?? "0", match[4]);

    if (match[1] === "end:") {
      if (pendingStartMs !== null && preceding.length > 0) {
        segments.push({
          startMs: pendingStartMs,
          text: preceding,
          endMs: timestamp,
          explicitEndTiming: true,
        });
        pendingStartMs = null;
      } else if (segments.length > 0) {
        const last = segments[segments.length - 1]!;
        if (timestamp > last.startMs) {
          last.endMs = timestamp;
          last.explicitEndTiming = true;
        }
      }
    } else {
      if (pendingStartMs !== null && preceding.length > 0) {
        segments.push({
          startMs: pendingStartMs,
          text: preceding,
          endMs: null,
          explicitEndTiming: false,
        });
      }
      pendingStartMs = timestamp;
    }
    lastIndex = match.index + match[0].length;
  }

  const trailing = rawBody.slice(lastIndex);
  if (pendingStartMs !== null && trailing.length > 0) {
    segments.push({
      startMs: pendingStartMs,
      text: trailing,
      endMs: null,
      explicitEndTiming: false,
    });
  }

  if (segments.length === 0) {
    return null;
  }

  const words: LyricWord[] = segments.map((seg, idx) => {
    const nextStart = segments[idx + 1]?.startMs ?? seg.startMs + Math.max(260, seg.text.trim().length * 95);
    return {
      text: seg.text,
      startMs: seg.startMs,
      endMs: Math.max(seg.startMs + 1, seg.endMs ?? nextStart),
      explicitTiming: true,
      explicitEndTiming: seg.explicitEndTiming,
    };
  });

  return {
    cleanText: segments.map((s) => s.text).join("").trim(),
    words,
  };
}

function buildEstimatedWords(text: string, startMs: number, endMs: number): LyricWord[] {
  const tokens = text.split(/(\s+)/).filter((t) => t.length > 0);
  if (tokens.length === 0) return [];

  const speakTokens = tokens.filter((t) => t.trim().length > 0);
  const totalWeight = Math.max(
    1,
    speakTokens.reduce((sum, t) => sum + Math.max(1, t.length), 0),
  );
  const spanMs = Math.max(400, endMs - startMs);

  const result: LyricWord[] = [];
  let cursorMs = startMs;

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i]!;
    if (token.trim().length === 0) {
      // Attach trailing space cleanly to preceding word so inline wrapping stays natural
      if (result.length > 0) {
        result[result.length - 1]!.text += token;
      }
      continue;
    }
    const share = (Math.max(1, token.length) / totalWeight) * spanMs;
    const wordStart = Math.round(cursorMs);
    const wordEnd = Math.round(cursorMs + share);
    result.push({
      text: token,
      startMs: wordStart,
      endMs: Math.max(wordStart + 60, wordEnd),
      explicitTiming: false,
      explicitEndTiming: false,
    });
    cursorMs += share;
  }

  return result;
}

export function parseLrcContent(rawLrc: string): ParsedLyrics {
  const linesRaw = rawLrc.replace(/\r\n/g, "\n").split("\n");
  let offsetMs = 0;
  let title: string | null = null;
  let artist: string | null = null;
  let hasWordTiming = false;

  const timedEntries: Array<{
    startMs: number;
    endMs: number | null;
    text: string;
    explicitWords: LyricWord[] | null;
  }> = [];
  const plainLines: string[] = [];

  for (const rawLine of linesRaw) {
    const line = rawLine.trim();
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
      plainLines.push(line);
      continue;
    }

    const rawBodyWithEnd = line.slice(bodyStartIndex);
    LINE_END_TAG_RE.lastIndex = 0;
    const lineEndMatch = LINE_END_TAG_RE.exec(rawBodyWithEnd);
    const explicitLineEnd = lineEndMatch
      ? parseTimestampMs(lineEndMatch[1] ?? "0", lineEndMatch[2] ?? "0", lineEndMatch[3])
      : null;
    const rawBody = rawBodyWithEnd.replace(LINE_END_TAG_RE, "").trim();
    const lineEndMs =
      explicitLineEnd !== null && timestamps.some((ts) => explicitLineEnd > ts)
        ? explicitLineEnd
        : null;
    const enhanced = parseEnhancedWords(rawBody);
    const cleanText = enhanced ? enhanced.cleanText : rawBody.replace(WORD_TAG_RE, "").trim();
    if (enhanced) {
      hasWordTiming = true;
    }

    if (!cleanText) {
      // Keep instrumental/interlude break marker if followed later by verses
      for (const ts of timestamps) {
        timedEntries.push({ startMs: ts, endMs: lineEndMs, text: "", explicitWords: null });
      }
      continue;
    }

    for (const ts of timestamps) {
      timedEntries.push({
        startMs: ts,
        endMs: lineEndMs,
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
        explicitEndTiming: false,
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
      if (entry.endMs !== null && (!prev.explicitEndTiming || entry.endMs > prev.endMs)) {
        prev.endMs = entry.endMs;
        prev.explicitEndTiming = true;
      }
      continue;
    }
    grouped.push({
      id: `lrc-${grouped.length}-${entry.startMs}`,
      startMs: entry.startMs,
      endMs: entry.endMs ?? entry.startMs + 4500,
      explicitEndTiming: entry.endMs !== null,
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
    if (!current.explicitEndTiming) {
      current.endMs = next ? Math.min(next.startMs, maxLeadMs) : maxLeadMs;
    }
    if (current.endMs <= current.startMs) {
      current.endMs = current.startMs + 1500;
    }
    const finalWord = current.words[current.words.length - 1];
    if (finalWord?.explicitEndTiming && finalWord.endMs > current.startMs) {
      current.endMs = finalWord.endMs;
      current.explicitEndTiming = true;
    }
    if (current.words.length === 0 && current.text.length > 0) {
      // Standard LRC timestamps apply to the whole line. Do not invent word-level
      // timestamps: render the line as one timed unit until enhanced LRC supplies
      // explicit per-word timing.
      current.words = [{
        text: current.text,
        startMs: current.startMs,
        endMs: current.endMs,
        explicitTiming: false,
        explicitEndTiming: false,
      }];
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
  if (!parsed.synced || parsed.lines.length === 0) {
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
        .replace(LINE_END_TAG_RE, "")
        .replace(WORD_TAG_RE, "")
        .trim(),
    )
    .filter((line) => line.length > 0 && !META_TAG_RE.test(line));
}
