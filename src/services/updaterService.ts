import { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";

function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export type UpdateStatus =
  | "idle"
  | "checking"
  | "up-to-date"
  | "available"
  | "downloading"
  | "installing"
  | "error";

export type UpdateErrorKind =
  | "offline"
  | "manifest-unavailable"
  | "download-failed"
  | "invalid-signature"
  | "install-failed"
  | "unconfigured"
  | "unknown";

export interface UpdaterSnapshot {
  status: UpdateStatus;
  currentVersion: string;
  availableVersion: string | null;
  releaseNotes: string | null;
  releaseDate: string | null;
  downloadProgressPct: number | null;
  downloadedBytes: number;
  totalBytes: number | null;
  errorKind: UpdateErrorKind | null;
  errorMessage: string | null;
  lastCheckedAt: number | null;
  dismissed: boolean;
}

export const UPDATE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

export type UpdateChannel = "stable" | "beta";

export const STABLE_UPDATE_ENDPOINT =
  "https://github.com/LuxShar007/atmos-releases/releases/latest/download/latest.json";
export const BETA_UPDATE_ENDPOINT =
  "https://github.com/LuxShar007/atmos-releases/releases/download/beta/latest-beta.json";
const TRUSTED_RELEASE_ORIGIN = "https://github.com/LuxShar007/atmos-releases/";

export function resolveUpdaterChannel(version: string): UpdateChannel {
  return version.includes("-") ? "beta" : "stable";
}

interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string | null;
}

export function parseSemver(raw: string): ParsedSemver | null {
  const clean = raw.trim().replace(/^v/i, "");
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(clean);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ?? null,
  };
}

export function compareSemver(aRaw: string, bRaw: string): number | null {
  const a = parseSemver(aRaw);
  const b = parseSemver(bRaw);
  if (!a || !b) return null;
  if (a.major !== b.major) return a.major > b.major ? 1 : -1;
  if (a.minor !== b.minor) return a.minor > b.minor ? 1 : -1;
  if (a.patch !== b.patch) return a.patch > b.patch ? 1 : -1;
  if (a.prerelease === b.prerelease) return 0;
  if (a.prerelease === null) return 1;
  if (b.prerelease === null) return -1;
  return a.prerelease.localeCompare(b.prerelease);
}

export function validateUpdateCandidate(input: {
  channel: UpdateChannel;
  currentVersion: string;
  targetVersion: string;
  endpointUrl: string;
  signaturePresent: boolean;
  platform: string;
}): { ok: true } | { ok: false; reason: string } {
  if (!input.endpointUrl.startsWith("https://") || !input.endpointUrl.startsWith(TRUSTED_RELEASE_ORIGIN)) {
    return { ok: false, reason: "Update source is not an official HTTPS Atmos release endpoint." };
  }
  if (!input.signaturePresent) {
    return { ok: false, reason: "Unsigned updates are blocked for security." };
  }
  if (input.platform !== "windows-x86_64") {
    return { ok: false, reason: `Unsupported update platform: ${input.platform}` };
  }
  const target = parseSemver(input.targetVersion);
  const current = parseSemver(input.currentVersion);
  if (!target || !current) {
    return { ok: false, reason: "Invalid version metadata in update manifest." };
  }
  if (input.channel === "stable" && (target.prerelease !== null || input.endpointUrl.includes("latest-beta.json"))) {
    return { ok: false, reason: "Stable builds reject beta or prerelease update manifests." };
  }
  const cmp = compareSemver(input.targetVersion, input.currentVersion);
  if (cmp === null || cmp <= 0) {
    return { ok: false, reason: "Downgrades and same-version installs are blocked." };
  }
  return { ok: true };
}

export function classifyUpdateError(
  err: unknown,
  stage: "check" | "download" | "install",
  online = typeof navigator !== "undefined" ? navigator.onLine : true,
): { kind: UpdateErrorKind; message: string } {
  const raw =
    err instanceof Error ? err.message : typeof err === "string" ? err : "Unknown error";
  const lower = raw.toLowerCase();

  if (!online || lower.includes("network") || lower.includes("dns") || lower.includes("timed out") || lower.includes("failed to connect")) {
    return {
      kind: "offline",
      message: "Unable to reach the update server. Check your internet connection and try again.",
    };
  }
  if (lower.includes("signature") || lower.includes("minisign") || lower.includes("pubkey") || lower.includes("public key")) {
    if (lower.includes("replace_with_founder_public_key") || lower.includes("invalid pubkey")) {
      return {
        kind: "unconfigured",
        message: "Updater signing key is not configured for this build.",
      };
    }
    return {
      kind: "invalid-signature",
      message: "Update package signature verification failed. Installation was blocked for security.",
    };
  }
  if (stage === "check" && (lower.includes("404") || lower.includes("manifest") || lower.includes("latest.json") || lower.includes("status") || lower.includes("json"))) {
    return {
      kind: "manifest-unavailable",
      message: "Release manifest is unavailable right now. Please try again later.",
    };
  }
  if (stage === "download") {
    return {
      kind: "download-failed",
      message: "Failed to download the update package. Please try again.",
    };
  }
  if (stage === "install") {
    return {
      kind: "install-failed",
      message: `Update installation failed: ${raw}`,
    };
  }
  return {
    kind: "unknown",
    message: raw || "Unable to complete update check.",
  };
}

type Listener = (snapshot: UpdaterSnapshot) => void;

class AtmosUpdaterController {
  private snapshot: UpdaterSnapshot = {
    status: "idle",
    currentVersion: "1.1.0",
    availableVersion: null,
    releaseNotes: null,
    releaseDate: null,
    downloadProgressPct: null,
    downloadedBytes: 0,
    totalBytes: null,
    errorKind: null,
    errorMessage: null,
    lastCheckedAt: null,
    dismissed: false,
  };

  private pendingUpdate: Update | null = null;
  private listeners = new Set<Listener>();
  private initialized = false;
  private startupTimer: number | null = null;
  private intervalTimer: number | null = null;
  private distributionChannel: "direct" | "msix" = "direct";

  setDistributionChannel(channel: "direct" | "msix"): void {
    this.distributionChannel = channel;
    if (channel === "msix") {
      if (this.startupTimer !== null) {
        window.clearTimeout(this.startupTimer);
        this.startupTimer = null;
      }
      if (this.intervalTimer !== null) {
        window.clearInterval(this.intervalTimer);
        this.intervalTimer = null;
      }
      this.pendingUpdate = null;
      if (this.snapshot.status === "available" || this.snapshot.status === "checking") {
        this.emit({
          status: "idle",
          availableVersion: null,
          releaseNotes: null,
          errorKind: null,
          errorMessage: null,
        });
      }
    }
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): UpdaterSnapshot {
    return this.snapshot;
  }

  private emit(patch: Partial<UpdaterSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const listener of this.listeners) {
      listener(this.snapshot);
    }
  }

  startLifecycle(): () => void {
    if (this.initialized || typeof window === "undefined") {
      return () => {};
    }
    this.initialized = true;

    if (isTauriRuntime()) {
      void getVersion()
        .then((v) => this.emit({ currentVersion: v }))
        .catch(() => {});

      if (this.distributionChannel !== "msix") {
        this.startupTimer = window.setTimeout(() => {
          void this.checkForUpdates(true);
        }, 4500);

        this.intervalTimer = window.setInterval(() => {
          void this.checkForUpdates(true);
        }, UPDATE_CHECK_INTERVAL_MS);
      }
    }

    return () => {
      if (this.startupTimer !== null) window.clearTimeout(this.startupTimer);
      if (this.intervalTimer !== null) window.clearInterval(this.intervalTimer);
      this.initialized = false;
    };
  }

  dismissPrompt(): void {
    this.emit({ dismissed: true });
  }

  async checkForUpdates(background = false): Promise<void> {
    if (this.distributionChannel === "msix") {
      this.emit({
        status: "up-to-date",
        availableVersion: null,
        errorKind: null,
        errorMessage: null,
        lastCheckedAt: Date.now(),
      });
      return;
    }

    if (!isTauriRuntime()) {
      if (!background) {
        this.emit({
          status: "error",
          errorKind: "unconfigured",
          errorMessage: "Automatic updates are only available in the installed Windows desktop app.",
          lastCheckedAt: Date.now(),
        });
      }
      return;
    }

    if (this.snapshot.status === "checking" || this.snapshot.status === "downloading" || this.snapshot.status === "installing") {
      return;
    }

    this.emit({
      status: "checking",
      errorKind: null,
      errorMessage: null,
      ...(background ? {} : { dismissed: false }),
    });

    try {
      const currentVersion = await getVersion().catch(() => this.snapshot.currentVersion);
      const channel = resolveUpdaterChannel(currentVersion);
      const update = await check();
      if (!update) {
        this.pendingUpdate = null;
        this.emit({
          status: "up-to-date",
          currentVersion,
          availableVersion: null,
          releaseNotes: null,
          releaseDate: null,
          downloadProgressPct: null,
          downloadedBytes: 0,
          totalBytes: null,
          lastCheckedAt: Date.now(),
        });
        return;
      }

      const validation = validateUpdateCandidate({
        channel,
        currentVersion,
        targetVersion: update.version,
        endpointUrl: channel === "beta" ? BETA_UPDATE_ENDPOINT : STABLE_UPDATE_ENDPOINT,
        signaturePresent: true,
        platform: "windows-x86_64",
      });
      if (!validation.ok) {
        this.pendingUpdate = null;
        this.emit({
          status: background ? "idle" : "error",
          errorKind: background ? null : "invalid-signature",
          errorMessage: background ? null : validation.reason,
          lastCheckedAt: Date.now(),
        });
        return;
      }

      this.pendingUpdate = update;
      this.emit({
        status: "available",
        currentVersion,
        availableVersion: update.version,
        releaseNotes: update.body ?? null,
        releaseDate: update.date ?? null,
        downloadProgressPct: null,
        downloadedBytes: 0,
        totalBytes: null,
        lastCheckedAt: Date.now(),
        dismissed: false,
      });
    } catch (err) {
      const classified = classifyUpdateError(err, "check");
      this.emit({
        status: background ? "idle" : "error",
        errorKind: background ? null : classified.kind,
        errorMessage: background ? null : classified.message,
        lastCheckedAt: Date.now(),
      });
    }
  }

  async installAndRestart(): Promise<void> {
    const update = this.pendingUpdate;
    if (!update) {
      return;
    }

    let downloadedBytes = 0;
    let totalBytes: number | null = null;
    let stage: "download" | "install" = "download";

    this.emit({
      status: "downloading",
      downloadProgressPct: 0,
      downloadedBytes: 0,
      totalBytes: null,
      errorKind: null,
      errorMessage: null,
    });

    try {
      await update.downloadAndInstall((event) => {
        if (event.event === "Started") {
          totalBytes = event.data.contentLength ?? null;
          this.emit({
            status: "downloading",
            totalBytes,
            downloadedBytes: 0,
            downloadProgressPct: 0,
          });
        } else if (event.event === "Progress") {
          downloadedBytes += event.data.chunkLength;
          const pct =
            totalBytes && totalBytes > 0
              ? Math.min(100, Math.round((downloadedBytes / totalBytes) * 100))
              : null;
          this.emit({
            status: "downloading",
            downloadedBytes,
            totalBytes,
            downloadProgressPct: pct,
          });
        } else if (event.event === "Finished") {
          stage = "install";
          this.emit({
            status: "installing",
            downloadProgressPct: 100,
          });
        }
      });

      await relaunch();
    } catch (err) {
      const classified = classifyUpdateError(err, stage);
      this.emit({
        status: "error",
        errorKind: classified.kind,
        errorMessage: classified.message,
      });
    }
  }
}

export const updaterService = new AtmosUpdaterController();

export function useUpdaterState(): UpdaterSnapshot {
  const [state, setState] = useState<UpdaterSnapshot>(() => updaterService.getSnapshot());
  useEffect(() => updaterService.subscribe(setState), []);
  return state;
}
