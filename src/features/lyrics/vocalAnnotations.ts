export interface VocalAnnotation {
  emoji: string;
  label: string;
}

const EXPLICIT_VOCAL_CUES: ReadonlyArray<{ pattern: RegExp; cue: VocalAnnotation }> = [
  { pattern: /(?:\[(?:laughs?|laughing|laughter)\]|\((?:laughs?|laughing)\))/i, cue: { emoji: "😂", label: "Laughter" } },
  { pattern: /(?:\[(?:spoken|speaking|talking|voiceover)\]|\((?:spoken|speaking)\))/i, cue: { emoji: "🗣️", label: "Spoken vocal" } },
  { pattern: /(?:\[(?:whispers?|whispering)\]|\((?:whispers?|whispering)\))/i, cue: { emoji: "🤫", label: "Whispered vocal" } },
  { pattern: /\[(?:ad[ -]?libs?|ad[ -]?lib)\]/i, cue: { emoji: "✨", label: "Ad-lib" } },
  { pattern: /(?:\[(?:sighs?|gasp(?:s|ing)?)\]|\((?:sighs?|gasp(?:s|ing)?)\))/i, cue: { emoji: "💨", label: "Sigh or gasp" } },
  { pattern: /(?:\[(?:cries|crying|sobs?)\]|\((?:crying|sobbing)\))/i, cue: { emoji: "😢", label: "Crying vocal" } },
];

const DISTINCT_NON_LEXICAL_CUES = new Map<string, VocalAnnotation>([
  ["ha", { emoji: "😂", label: "Laughing ad-lib" }],
  ["haha", { emoji: "😂", label: "Laughing ad-lib" }],
  ["hahaha", { emoji: "😂", label: "Laughing ad-lib" }],
  ["ha-ha", { emoji: "😂", label: "Laughing ad-lib" }],
  ["woo", { emoji: "🎤", label: "Vocal ad-lib" }],
  ["whoo", { emoji: "🎤", label: "Vocal ad-lib" }],
  ["whoa", { emoji: "🎤", label: "Vocal ad-lib" }],
  ["mmm", { emoji: "🎶", label: "Vocal ad-lib" }],
  ["hmm", { emoji: "🎶", label: "Vocal ad-lib" }],
]);

/**
 * Annotates only explicit performance cues or isolated non-lexical vocalizations.
 * Ordinary lyrics such as "oh", "yeah", and "baby" are intentionally untouched.
 */
export function getVocalAnnotation(text: string): VocalAnnotation | null {
  const normalized = text.trim();
  if (!normalized) return null;

  for (const entry of EXPLICIT_VOCAL_CUES) {
    if (entry.pattern.test(normalized)) return entry.cue;
  }

  const isolated = normalized
    .toLocaleLowerCase()
    .replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "")
    .replace(/[!?.,]+$/g, "");
  return DISTINCT_NON_LEXICAL_CUES.get(isolated) ?? null;
}
