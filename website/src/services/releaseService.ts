import {
  INSTALLER_FILENAME,
  RELEASES_REPO_SLUG,
  STABLE_FALLBACK_RELEASE,
  type PublishedReleaseInfo,
} from "@/config/release";

export type ReleaseMetadataStatus = "loading" | "live" | "unavailable";

export interface ReleaseMetadataResult {
  status: ReleaseMetadataStatus;
  release: PublishedReleaseInfo;
  errorMessage: string | null;
}

interface GitHubReleaseAsset {
  name: string;
  size: number;
  browser_download_url: string;
}

interface GitHubLatestReleasePayload {
  tag_name?: string;
  draft?: boolean;
  prerelease?: boolean;
  published_at?: string;
  html_url?: string;
  body?: string;
  assets?: GitHubReleaseAsset[];
}

const CACHE_KEY = "atmos_latest_stable_release_v1";
const CACHE_TTL_MS = 5 * 60 * 1000;

let memoryCache: { expiresAt: number; result: ReleaseMetadataResult } | null = null;

function formatBytesMb(bytes: number | null): string {
  if (!bytes || bytes <= 0) return STABLE_FALLBACK_RELEASE.installerSizeLabel;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function parseReleaseNotes(body: string | undefined): string[] {
  if (!body) return STABLE_FALLBACK_RELEASE.notes;
  const lines = body
    .split(/\r?\n/)
    .map((l) => l.replace(/^[-*]\s*/, "").trim())
    .filter((l) => l.length > 0 && !l.startsWith("#"));
  return lines.length > 0 ? lines.slice(0, 8) : STABLE_FALLBACK_RELEASE.notes;
}

export function parseGitHubReleasePayload(payload: GitHubLatestReleasePayload): PublishedReleaseInfo | null {
  if (!payload.tag_name || payload.draft || payload.prerelease) {
    return null;
  }
  const assets = payload.assets ?? [];
  const installer = assets.find((a) => a.name === INSTALLER_FILENAME);
  const checksums = assets.find((a) => a.name === "SHA256SUMS.txt");

  return {
    ...STABLE_FALLBACK_RELEASE,
    version: payload.tag_name.replace(/^v/i, ""),
    tag: payload.tag_name,
    publishedDate: payload.published_at ? payload.published_at.slice(0, 10) : STABLE_FALLBACK_RELEASE.publishedDate,
    installerSizeBytes: installer?.size ?? STABLE_FALLBACK_RELEASE.installerSizeBytes,
    installerSizeLabel: formatBytesMb(installer?.size ?? null),
    installerUrl: installer?.browser_download_url ?? STABLE_FALLBACK_RELEASE.installerUrl,
    releaseUrl: payload.html_url ?? STABLE_FALLBACK_RELEASE.releaseUrl,
    checksumsUrl: checksums?.browser_download_url ?? STABLE_FALLBACK_RELEASE.checksumsUrl,
    notes: parseReleaseNotes(payload.body),
  };
}

export async function fetchLatestStableRelease(forceRefresh = false): Promise<ReleaseMetadataResult> {
  const now = Date.now();
  if (!forceRefresh && memoryCache && memoryCache.expiresAt > now) {
    return memoryCache.result;
  }

  if (!forceRefresh && typeof window !== "undefined" && window.sessionStorage) {
    try {
      const raw = window.sessionStorage.getItem(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { expiresAt: number; result: ReleaseMetadataResult };
        if (parsed.expiresAt > now && parsed.result?.release) {
          memoryCache = parsed;
          return parsed.result;
        }
      }
    } catch {
      // Ignore invalid sessionStorage cache
    }
  }

  try {
    const res = await fetch(
      `https://api.github.com/repos/${RELEASES_REPO_SLUG}/releases/latest`,
      { headers: { Accept: "application/vnd.github+json" } },
    );
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const payload = (await res.json()) as GitHubLatestReleasePayload;
    const parsed = parseGitHubReleasePayload(payload);
    if (!parsed) {
      throw new Error("No published stable release found");
    }

    const result: ReleaseMetadataResult = {
      status: "live",
      release: parsed,
      errorMessage: null,
    };
    memoryCache = { expiresAt: now + CACHE_TTL_MS, result };
    if (typeof window !== "undefined" && window.sessionStorage) {
      try {
        window.sessionStorage.setItem(CACHE_KEY, JSON.stringify(memoryCache));
      } catch {
        // Ignore storage quota errors
      }
    }
    return result;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unable to reach release API";
    return {
      status: "unavailable",
      release: STABLE_FALLBACK_RELEASE,
      errorMessage: `Live release metadata unavailable (${message}). Showing last verified stable release v${STABLE_FALLBACK_RELEASE.version}.`,
    };
  }
}

export function clearReleaseMetadataCache(): void {
  memoryCache = null;
  if (typeof window !== "undefined" && window.sessionStorage) {
    window.sessionStorage.removeItem(CACHE_KEY);
  }
}
