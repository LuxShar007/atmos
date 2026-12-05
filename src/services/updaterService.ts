import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getVersion } from "@tauri-apps/api/app";
import { relaunch } from "@tauri-apps/plugin-process";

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

export const TRUSTED_RELEASE_ASSET_PREFIX =
  "https://github.com/LuxShar007/atmos/releases/download/";

interface NativeUpdateInfo {
  version: string;
  body: string | null;
  date: string | null;
  manifestUrl: string;
  signaturePresent: boolean;
}

interface NativeUpdateCheck {
  channel: UpdateChannel;
  manifestAvailable: boolean;
  update: NativeUpdateInfo | null;
  message: string | null;
}

interface NativeUpdateProgress {
  stage: "started" | "progress" | "finished";
  downloadedBytes: number;
  totalBytes: number | null;
}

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
  const expectedManifest = input.channel === "beta" ? "/latest-beta.json" : "/latest.json";
  if (
    !input.endpointUrl.startsWith(TRUSTED_RELEASE_ASSET_PREFIX) ||
    !input.endpointUrl.endsWith(expectedManifest)
  ) {
    return { ok: false, reason: "Update source is not the published Atmos manifest for this channel." };
  }
  if (!input.signaturePresent) {
    return { ok: false, reason: "Unsigned updates are blocked for security." };
  }
  if (input.platform !== "windows-x86_64") {
    return { ok: false, reason: "Unsupported update platform: " + input.platform };
  }
  const target = parseSemver(input.targetVersion);
  const current = parseSemver(input.currentVersion);
  if (!target || !current) {
    return { ok: false, reason: "Invalid version metadata in update manifest." };
  }
  if (input.channel === "stable" && target.prerelease !== null) {
    return { ok: false, reason: "Stable builds reject beta or prerelease update manifests." };
  }
  if (input.channel === "beta" && target.prerelease === null) {
    return { ok: false, reason: "Beta builds only consume published prerelease manifests." };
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

  if (
    !online ||
    lower.includes("network") ||
    lower.includes("dns") ||
    lower.includes("timed out") ||
    lower.includes("failed to connect") ||
    lower.includes("could not reach the atmos release service")
  ) {
    return {
      kind: "offline",
      message: "Unable to reach the update server. Check your internet connection and try again.",
    };
  }
  if (
    lower.includes("signature") ||
    lower.includes("minisign") ||
    lower.includes("pubkey") ||
    lower.includes("public key")
  ) {
    return {
      kind: "invalid-signature",
      message: "Update package signature verification failed. Installation was blocked for security.",
    };
  }
  if (
    stage === "check" &&
    (lower.includes("404") ||
      lower.includes("manifest") ||
      lower.includes("latest.json") ||
      lower.includes("release index") ||
      lower.includes("http 403") ||
      lower.includes("http 429"))
  ) {
    return {
      kind: "manifest-unavailable",
      message: raw || "The published Atmos update manifest is temporarily unavailable.",
    };
  }
  if (stage === "download") {
    return {
      kind: "download-failed",
      message: "Failed to download the update package: " + raw,
    };
  }
  if (stage === "install") {
    return {
      kind: "install-failed",
      message: "Update installation failed: " + raw,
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
    currentVersion: "1.0.0",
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

  private pendingUpdate: NativeUpdateInfo | null = null;
  private pendingChannel: UpdateChannel | null = null;
  private listeners = new Set<Listener>();
  private initialized = false;
  private startupTimer: number | null = null;
  private intervalTimer: number | null = null;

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
        .then((version) => this.emit({ currentVersion: version }))
        .catch(() => {});

      this.startupTimer = window.setTimeout(() => {
        void this.checkForUpdates(true);
      }, 4500);

      this.intervalTimer = window.setInterval(() => {
        void this.checkForUpdates(true);
      }, UPDATE_CHECK_INTERVAL_MS);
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

    if (
      this.snapshot.status === "checking" ||
      this.snapshot.status === "downloading" ||
      this.snapshot.status === "installing"
    ) {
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
      const result = await invoke<NativeUpdateCheck>("check_for_app_updates", { channel });

      if (!result.manifestAvailable) {
        this.pendingUpdate = null;
        this.pendingChannel = null;
        this.emit({
          status: "up-to-date",
          currentVersion,
          availableVersion: null,
          releaseNotes: null,
          releaseDate: null,
          downloadProgressPct: null,
          downloadedBytes: 0,
          totalBytes: null,
          errorKind: null,
          errorMessage: result.message ?? ("No published " + channel + " update manifest is available yet."),
          lastCheckedAt: Date.now(),
        });
        return;
      }

      if (!result.update) {
        this.pendingUpdate = null;
        this.pendingChannel = null;
        this.emit({
          status: "up-to-date",
          currentVersion,
          availableVersion: null,
          releaseNotes: null,
          releaseDate: null,
          downloadProgressPct: null,
          downloadedBytes: 0,
          totalBytes: null,
          errorKind: null,
          errorMessage: null,
          lastCheckedAt: Date.now(),
        });
        return;
      }

      const update = result.update;
      const expectedManifest = channel === "beta" ? "/latest-beta.json" : "/latest.json";
      const trustedManifest =
        update.manifestUrl.startsWith(TRUSTED_RELEASE_ASSET_PREFIX) &&
        update.manifestUrl.endsWith(expectedManifest);
      const versionComparison = compareSemver(update.version, currentVersion);

      // A trusted but older/equal published manifest is not a signature failure.
      // This can happen when an installed test build is ahead of the public release.
      if (trustedManifest && versionComparison !== null && versionComparison <= 0) {
        this.pendingUpdate = null;
        this.pendingChannel = null;
        this.emit({
          status: "up-to-date",
          currentVersion,
          availableVersion: null,
          releaseNotes: null,
          releaseDate: null,
          downloadProgressPct: null,
          downloadedBytes: 0,
          totalBytes: null,
          errorKind: null,
          errorMessage: versionComparison === 0
            ? "You're already on the latest published version."
            : `You're running v${currentVersion}, which is newer than the latest published ${channel} release (v${update.version}).`,
          lastCheckedAt: Date.now(),
        });
        return;
      }

      const validation = validateUpdateCandidate({
        channel,
        currentVersion,
        targetVersion: update.version,
        endpointUrl: update.manifestUrl,
        signaturePresent: update.signaturePresent,
        platform: "windows-x86_64",
      });
      if (!validation.ok) {
        this.pendingUpdate = null;
        this.pendingChannel = null;
        this.emit({
          status: "error",
          errorKind: "invalid-signature",
          errorMessage: validation.reason,
          lastCheckedAt: Date.now(),
        });
        return;
      }

      this.pendingUpdate = update;
      this.pendingChannel = channel;
      this.emit({
        status: "available",
        currentVersion,
        availableVersion: update.version,
        releaseNotes: update.body,
        releaseDate: update.date,
        downloadProgressPct: null,
        downloadedBytes: 0,
        totalBytes: null,
        errorKind: null,
        errorMessage: null,
        lastCheckedAt: Date.now(),
        dismissed: false,
      });
    } catch (error) {
      const classified = classifyUpdateError(error, "check");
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
    const channel = this.pendingChannel;
    if (!update || !channel || !isTauriRuntime()) {
      return;
    }

    let stage: "download" | "install" = "download";
    let unlisten: UnlistenFn | null = null;

    this.emit({
      status: "downloading",
      downloadProgressPct: 0,
      downloadedBytes: 0,
      totalBytes: null,
      errorKind: null,
      errorMessage: null,
    });

    try {
      unlisten = await listen<NativeUpdateProgress>("atmos://updater-progress", ({ payload }) => {
        const downloadedBytes = payload.downloadedBytes;
        const totalBytes = payload.totalBytes;
        if (payload.stage === "finished") {
          stage = "install";
          this.emit({
            status: "installing",
            downloadProgressPct: 100,
            downloadedBytes,
            totalBytes,
          });
          return;
        }

        const progress =
          totalBytes && totalBytes > 0
            ? Math.min(100, Math.round((downloadedBytes / totalBytes) * 100))
            : null;
        this.emit({
          status: "downloading",
          downloadedBytes,
          totalBytes,
          downloadProgressPct: progress,
        });
      });

      await invoke<void>("install_app_update", {
        channel,
        expectedVersion: update.version,
      });

      await relaunch();
    } catch (error) {
      const classified = classifyUpdateError(error, stage);
      this.emit({
        status: "error",
        errorKind: classified.kind,
        errorMessage: classified.message,
      });
    } finally {
      unlisten?.();
    }
  }
}

export const updaterService = new AtmosUpdaterController();

export function useUpdaterState(): UpdaterSnapshot {
  const [state, setState] = useState<UpdaterSnapshot>(() => updaterService.getSnapshot());
  useEffect(() => updaterService.subscribe(setState), []);
  return state;
}
