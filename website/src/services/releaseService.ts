import {
  CHANGELOG,
  INSTALLER_FILENAME,
  RELEASES_REPO_SLUG,
  STABLE_FALLBACK_RELEASE,
  type ChangelogEntry,
  type PublishedReleaseInfo,
} from "@/config/release";

export type ReleaseMetadataStatus = "loading" | "live" | "unavailable";

export interface ReleaseMetadataResult {
  status: ReleaseMetadataStatus;
  release: PublishedReleaseInfo;
  prerelease: PublishedReleaseInfo | null;
  stableChangelog: ChangelogEntry[];
  betaChangelog: ChangelogEntry[];
  errorMessage: string | null;
}

interface GitHubReleaseAsset {
  name: string;
  size: number;
  browser_download_url: string;
}

export interface GitHubReleasePayload {
  tag_name?: string;
  draft?: boolean;
  prerelease?: boolean;
  published_at?: string;
  html_url?: string;
  body?: string;
  assets?: GitHubReleaseAsset[];
}

const CACHE_KEY = "atmos_releases_state_v2";
const CACHE_TTL_MS = 5 * 60 * 1000;

let memoryCache: { expiresAt: number; result: ReleaseMetadataResult } | null = null;

function formatBytesMb(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "Size unavailable";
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

const OFFICIAL_ASSET_PREFIX = `https://github.com/${RELEASES_REPO_SLUG}/releases/download/`;

function isTrustedAssetUrl(url: string | undefined): boolean {
  return typeof url === "string" && url.startsWith(OFFICIAL_ASSET_PREFIX);
}

export function parseGitHubReleasePayload(
  payload: GitHubReleasePayload,
  allowPrerelease = false,
): PublishedReleaseInfo | null {
  if (!payload || typeof payload !== "object") return null;
  if (!payload.tag_name || payload.draft || (!allowPrerelease && payload.prerelease)) {
    return null;
  }

  const assets = Array.isArray(payload.assets) ? payload.assets : [];
  const installer = assets.find((a) => a.name === INSTALLER_FILENAME);
  const checksums = assets.find((a) => a.name === "SHA256SUMS.txt");
  const manifestName = payload.prerelease ? "latest-beta.json" : "latest.json";
  const updaterManifest =
    assets.find((a) => a.name === manifestName) ??
    assets.find((a) => a.name === "latest.json");

  const installerAvailable = Boolean(
    installer && isTrustedAssetUrl(installer.browser_download_url) && installer.size > 0,
  );
  const checksumsAvailable = Boolean(
    checksums && isTrustedAssetUrl(checksums.browser_download_url),
  );
  const updaterManifestAvailable = Boolean(
    updaterManifest && isTrustedAssetUrl(updaterManifest.browser_download_url),
  );

  return {
    ...STABLE_FALLBACK_RELEASE,
    version: payload.tag_name.replace(/^v/i, ""),
    tag: payload.tag_name,
    publishedDate: payload.published_at
      ? payload.published_at.slice(0, 10)
      : STABLE_FALLBACK_RELEASE.publishedDate,
    installerSizeBytes: installer?.size ?? null,
    installerSizeLabel: installerAvailable ? formatBytesMb(installer?.size ?? null) : "Unavailable",
    installerAvailable,
    installerUrl: installerAvailable ? installer!.browser_download_url : null,
    releaseUrl: payload.html_url ?? STABLE_FALLBACK_RELEASE.releaseUrl,
    checksumsAvailable,
    checksumsUrl: checksumsAvailable ? checksums!.browser_download_url : null,
    updaterManifestAvailable,
    notes: parseReleaseNotes(payload.body),
  };
}

export function parseReleasesList(payloads: unknown): {
  latestStable: PublishedReleaseInfo | null;
  latestPrerelease: PublishedReleaseInfo | null;
  stableChangelog: ChangelogEntry[];
  betaChangelog: ChangelogEntry[];
} {
  if (!Array.isArray(payloads)) {
    return {
      latestStable: null,
      latestPrerelease: null,
      stableChangelog: CHANGELOG,
      betaChangelog: [],
    };
  }

  const published = payloads.filter(
    (p): p is GitHubReleasePayload =>
      Boolean(p && typeof p === "object" && (p as GitHubReleasePayload).tag_name && !(p as GitHubReleasePayload).draft),
  );

  const stablePayloads = published.filter((p) => !p.prerelease);
  const betaPayloads = published.filter((p) => Boolean(p.prerelease));

  const latestStable =
    stablePayloads.length > 0 ? parseGitHubReleasePayload(stablePayloads[0]!) : null;
  const latestPrerelease =
    betaPayloads.length > 0 ? parseGitHubReleasePayload(betaPayloads[0]!, true) : null;

  const toEntry = (
    p: GitHubReleasePayload,
    channel: "Stable" | "Release Candidate",
  ): ChangelogEntry => ({
    version: (p.tag_name ?? "").replace(/^v/i, ""),
    date: p.published_at ? p.published_at.slice(0, 10) : "",
    channel,
    highlights: parseReleaseNotes(p.body),
  });

  return {
    latestStable,
    latestPrerelease,
    stableChangelog:
      stablePayloads.length > 0
        ? stablePayloads.map((p) => toEntry(p, "Stable"))
        : CHANGELOG,
    betaChangelog: betaPayloads.map((p) => toEntry(p, "Release Candidate")),
  };
}

export async function fetchLatestStableRelease(
  forceRefresh = false,
): Promise<ReleaseMetadataResult> {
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
      // Ignore corrupt cache
    }
  }

  try {
    const res = await fetch(
      `https://api.github.com/repos/${RELEASES_REPO_SLUG}/releases?per_page=15`,
      { headers: { Accept: "application/vnd.github+json" } },
    );
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const rawList: unknown = await res.json();
    const { latestStable, latestPrerelease, stableChangelog, betaChangelog } =
      parseReleasesList(rawList);
    if (!latestStable && !latestPrerelease) {
      throw new Error("No published release found");
    }

    const stableRelease: PublishedReleaseInfo = latestStable ?? {
      ...STABLE_FALLBACK_RELEASE,
      installerAvailable: false,
      installerUrl: null,
      checksumsAvailable: false,
      checksumsUrl: null,
      installerSizeLabel: "Unavailable",
    };

    const result: ReleaseMetadataResult = {
      status: "live",
      release: stableRelease,
      prerelease: latestPrerelease,
      stableChangelog,
      betaChangelog,
      errorMessage:
        latestStable && !latestStable.installerAvailable
          ? `Published release ${latestStable.tag} is missing ${INSTALLER_FILENAME}.`
          : null,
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
      release: {
        ...STABLE_FALLBACK_RELEASE,
        installerAvailable: false,
        installerUrl: null,
        checksumsAvailable: false,
        checksumsUrl: null,
        installerSizeLabel: "Unavailable",
      },
      stableChangelog: CHANGELOG,
      prerelease: null,
      betaChangelog: [],
      errorMessage: `Live release metadata unavailable (${message}).`,
    };
  }
}

export function clearReleaseMetadataCache(): void {
  memoryCache = null;
  if (typeof window !== "undefined" && window.sessionStorage) {
    window.sessionStorage.removeItem(CACHE_KEY);
  }
}
