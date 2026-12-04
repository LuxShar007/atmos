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
  if (!WORD_TAG_RE.test(rawBody)) {
    return null;
  }

  WORD_TAG_RE.lastIndex = 0;
  const segments: Array<{ startMs: number; text: string }> = [];
  let match: RegExpExecArray | null;
  let lastIndex = 0;
  let pendingStartMs: number | null = null;

  while ((match = WORD_TAG_RE.exec(rawBody)) !== null) {
    const preceding = rawBody.slice(lastIndex, match.index);
    if (pendingStartMs !== null && preceding.length > 0) {
      segments.push({ startMs: pendingStartMs, text: preceding });
    }
    pendingStartMs = parseTimestampMs(match[1] ?? "0", match[2] ?? "0", match[3]);
    lastIndex = match.index + match[0].length;
  }

  const trailing = rawBody.slice(lastIndex);
  if (pendingStartMs !== null && trailing.length > 0) {
    segments.push({ startMs: pendingStartMs, text: trailing });
  }

  if (segments.length === 0) {
    return null;
  }

  const words: LyricWord[] = segments.map((seg, idx) => {
    const nextStart = segments[idx + 1]?.startMs ?? seg.startMs + Math.max(260, seg.text.trim().length * 95);
    return {
      text: seg.text,
      startMs: seg.startMs,
      endMs: Math.max(seg.startMs + 80, nextStart),
      explicitTiming: true,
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
    });
    cursorMs += share;
  }

  return result;
}

function parseYamlScalar(raw: string): string {
  const value = raw.trim();
  if (!value) return "";
  if (value.startsWith("'") && value.endsWith("'")) {
    return value.slice(1, -1).replace(/''/g, "'");
  }
  if (value.startsWith('"') && value.endsWith('"')) {
    try {
      return JSON.parse(value) as string;
    } catch {
      return value.slice(1, -1);
    }
  }
  return value;
}

/**
 * Parses the deliberately small, data-only subset of LRCLIB Lyricsfile YAML.
 * It supports metadata, line timings and optional word timings; it does not
 * evaluate YAML tags, aliases, anchors, or arbitrary object structures.
 */
function parseLyricsfile(raw: string): ParsedLyrics | null {
  type TimedWord = { text: string; startMs: number | null; endMs: number | null };
  type TimedLine = {
    text: string;
    startMs: number | null;
    endMs: number | null;
    words: TimedWord[];
  };

  const parsedLines: TimedLine[] = [];
  let section: "root" | "metadata" | "lines" = "root";
  let currentLine: TimedLine | null = null;
  let currentWord: TimedWord | null = null;
  let title: string | null = null;
  let artist: string | null = null;

  const finishWord = () => {
    if (currentLine && currentWord) currentLine.words.push(currentWord);
    currentWord = null;
  };
  const finishLine = () => {
    finishWord();
    if (currentLine) parsedLines.push(currentLine);
    currentLine = null;
  };
  const setTimedField = (
    target: { text?: string; startMs: number | null; endMs: number | null },
    key: string,
    value: string,
  ) => {
    if (key === "text") target.text = parseYamlScalar(value);
    else if (key === "start_ms" || key === "startMs") {
      const n = Number(value.trim());
      if (Number.isFinite(n)) target.startMs = n;
    } else if (key === "end_ms" || key === "endMs") {
      const n = Number(value.trim());
      if (Number.isFinite(n)) target.endMs = n;
    }
  };

  for (const rawLine of raw.replace(/\r\n?/g, "\n").split("\n")) {
    if (!rawLine.trim() || /^\s*#/.test(rawLine)) continue;
    const indent = rawLine.match(/^ */)?.[0].length ?? 0;
    const line = rawLine.trim();

    if (indent === 0 && line === "metadata:") {
      section = "metadata";
      continue;
    }
    if (indent === 0 && line === "lines:") {
      finishLine();
      section = "lines";
      continue;
    }
    if (indent === 0 && /^(plain|plainLyrics|syncedLyrics):/.test(line)) {
      finishLine();
      break;
    }

    if (section === "metadata" && indent >= 2) {
      const field = line.match(/^(title|artist):\s*(.*)$/);
      if (field) {
        const value = parseYamlScalar(field[2] ?? "");
        if (field[1] === "title") title = value || title;
        if (field[1] === "artist") artist = value || artist;
      }
      continue;
    }
    if (section !== "lines") continue;

    if (indent === 2 && line.startsWith("-")) {
      finishLine();
      currentLine = { text: "", startMs: null, endMs: null, words: [] };
      currentWord = null;
      const inlineField = line.slice(1).trim().match(/^(text|start_ms|startMs|end_ms|endMs):\s*(.*)$/);
      if (inlineField) setTimedField(currentLine, inlineField[1]!, inlineField[2] ?? "");
      continue;
    }
    if (!currentLine) continue;

    if (indent === 4 && line === "words:") {
      finishWord();
      continue;
    }
    if (indent === 6 && line.startsWith("-")) {
      finishWord();
      currentWord = { text: "", startMs: null, endMs: null };
      const inlineField = line.slice(1).trim().match(/^(text|start_ms|startMs|end_ms|endMs):\s*(.*)$/);
      if (inlineField) setTimedField(currentWord, inlineField[1]!, inlineField[2] ?? "");
      continue;
    }

    const field = line.match(/^(text|start_ms|startMs|end_ms|endMs):\s*(.*)$/);
    if (!field) continue;
    if (indent >= 8 && currentWord) {
      setTimedField(currentWord, field[1]!, field[2] ?? "");
    } else if (indent >= 4) {
      finishWord();
      setTimedField(currentLine, field[1]!, field[2] ?? "");
    }
  }
  finishLine();

  const valid = parsedLines
    .filter((line) => line.startMs !== null && Number.isFinite(line.startMs))
    .sort((a, b) => (a.startMs ?? 0) - (b.startMs ?? 0));
  if (valid.length === 0) return null;

  const lines: LyricLine[] = valid.map((line, index) => {
    const startMs = Math.max(0, Math.round(line.startMs ?? 0));
    const nextStart = valid[index + 1]?.startMs;
    const inferredEnd = nextStart !== null && nextStart !== undefined
      ? Math.round(nextStart)
      : startMs + 4500;
    const endMs = Math.max(startMs + 80, Math.round(line.endMs ?? inferredEnd));
    const sortedWords = line.words
      .filter((word) => word.startMs !== null && Number.isFinite(word.startMs))
      .sort((a, b) => (a.startMs ?? 0) - (b.startMs ?? 0));
    const words: LyricWord[] = sortedWords.map((word, wordIndex) => {
      const wordStart = Math.max(startMs, Math.round(word.startMs ?? startMs));
      const inferredWordEnd = sortedWords[wordIndex + 1]?.startMs ?? endMs;
      return {
        text: word.text,
        startMs: wordStart,
        endMs: Math.max(wordStart + 40, Math.round(word.endMs ?? inferredWordEnd)),
        explicitTiming: true,
      };
    });
    const text = line.text || words.map((word) => word.text).join("").trim();
    return {
      id: `lyricsfile-${index}-${startMs}`,
      startMs,
      endMs,
      text,
      translation: null,
      words,
    };
  }).filter((line) => line.text.trim().length > 0);

  if (lines.length === 0) return null;
  return {
    synced: true,
    hasWordTiming: lines.some((line) => line.words.some((word) => word.explicitTiming)),
    offsetMs: 0,
    title,
    artist,
    lines,
  };
}

export function parseLrcContent(rawLrc: string): ParsedLyrics {
  if (/^\s*version:\s*['"]?1\.0['"]?/m.test(rawLrc) && /^lines:\s*$/m.test(rawLrc)) {
    const lyricsfile = parseLyricsfile(rawLrc);
    if (lyricsfile) return lyricsfile;
  }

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

    const rawBody = line.slice(bodyStartIndex).trim();
    const enhanced = parseEnhancedWords(rawBody);
    const cleanText = enhanced ? enhanced.cleanText : rawBody.replace(WORD_TAG_RE, "").trim();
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
    .map((line) => line.replace(LINE_TAG_RE, "").replace(WORD_TAG_RE, "").trim())
    .filter((line) => line.length > 0 && !META_TAG_RE.test(line));
}
