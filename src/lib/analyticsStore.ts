export interface LocalUsageSummary {
  sessions: number;
  topCoverStyles: Record<string, number>;
  topLyricsModes: Record<string, number>;
  lastActiveIso: string | null;
}

export interface FeedbackSubmission {
  rating: number;
  category: "love" | "bug" | "improvement";
  message: string;
}

const USAGE_KEY = "atmos.analytics.usage.v1";
const OPT_IN_KEY = "atmos.analytics.optIn.v1";

export function isAnalyticsOptedIn(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(OPT_IN_KEY);
    return raw === null ? true : raw === "true";
  } catch {
    return true;
  }
}

export function setAnalyticsOptIn(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(OPT_IN_KEY, String(enabled));
  } catch {
    // ignore storage errors
  }
}

export function getLocalUsageSummary(): LocalUsageSummary {
  const empty: LocalUsageSummary = {
    sessions: 0,
    topCoverStyles: {},
    topLyricsModes: {},
    lastActiveIso: null,
  };
  if (typeof window === "undefined") return empty;
  try {
    const raw = window.localStorage.getItem(USAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<LocalUsageSummary>;
    return {
      sessions: typeof parsed.sessions === "number" ? parsed.sessions : 0,
      topCoverStyles: parsed.topCoverStyles ?? {},
      topLyricsModes: parsed.topLyricsModes ?? {},
      lastActiveIso: typeof parsed.lastActiveIso === "string" ? parsed.lastActiveIso : null,
    };
  } catch {
    return empty;
  }
}

export function recordFeatureUsage(
  kind: "session" | "coverStyle" | "lyricsMode",
  value?: string,
): void {
  if (typeof window === "undefined" || !isAnalyticsOptedIn()) return;
  try {
    const cur = getLocalUsageSummary();
    if (kind === "session") {
      cur.sessions += 1;
    } else if (kind === "coverStyle" && value) {
      cur.topCoverStyles[value] = (cur.topCoverStyles[value] ?? 0) + 1;
    } else if (kind === "lyricsMode" && value) {
      cur.topLyricsModes[value] = (cur.topLyricsModes[value] ?? 0) + 1;
    }
    cur.lastActiveIso = new Date().toISOString();
    window.localStorage.setItem(USAGE_KEY, JSON.stringify(cur));
  } catch {
    // ignore storage errors
  }
}

export async function submitUserFeedback(
  payload: FeedbackSubmission,
  endpoint = "https://atmos-desktop.vercel.app/api/feedback",
): Promise<{ ok: boolean; offlineSaved?: boolean }> {
  try {
    const resp = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...payload,
        usage: isAnalyticsOptedIn() ? getLocalUsageSummary() : null,
        submittedAt: new Date().toISOString(),
      }),
    });
    return { ok: resp.ok };
  } catch {
    return { ok: false, offlineSaved: true };
  }
}
