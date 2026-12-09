import { AlertTriangle, Download, ExternalLink, RefreshCw, ShieldCheck } from "lucide-react";
import {
  INSTALLER_FILENAME,
  RELEASES_URL,
  UPCOMING_APP_VERSION,
  type PublishedReleaseInfo,
} from "@/config/release";
import type { ReleaseMetadataStatus } from "@/services/releaseService";

interface DownloadPageProps {
  release: PublishedReleaseInfo;
  prerelease?: PublishedReleaseInfo | null;
  metadataStatus: ReleaseMetadataStatus;
  metadataError: string | null;
  onRefreshMetadata: () => void;
}

export function DownloadPage({
  release,
  prerelease = null,
  metadataStatus,
  metadataError,
  onRefreshMetadata,
}: DownloadPageProps) {
  return (
    <div className="space-y-8">
      <div className="atmos-stage flex flex-col justify-between gap-6 rounded-3xl p-7 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-medium tracking-wider text-[#B8A9FF] uppercase">
            Latest Published Stable Release · {release.tag}
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white">
            Download Atmos for Windows
          </h1>
          <p className="mt-2 text-sm text-white/65">
            {release.architecture} · {release.installerFormat} · {release.installerSizeLabel} ·
            Published {release.publishedDate}
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:items-end">
          {release.installerAvailable && release.installerUrl ? (
            <a
              href={release.installerUrl}
              download={INSTALLER_FILENAME}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#7C5CFF] px-5 py-3 text-sm font-semibold text-white transition hover:brightness-110"
            >
              <Download className="h-4 w-4" />
              Download {INSTALLER_FILENAME}
            </a>
          ) : (
            <span className="inline-flex items-center justify-center rounded-xl border border-white/12 bg-white/5 px-5 py-3 text-sm font-medium text-white/60">
              Installer unavailable
            </span>
          )}
          <div className="flex items-center gap-4 text-xs font-medium text-white/65">
            <a
              href={RELEASES_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-white"
            >
              Previous releases
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <button
              type="button"
              onClick={onRefreshMetadata}
              className="inline-flex items-center gap-1 hover:text-white"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${metadataStatus === "loading" ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
          </div>
        </div>
      </div>

      {(metadataStatus === "unavailable" || !release.installerAvailable) && metadataError && (
        <div
          role="status"
          className="rounded-2xl border border-white/12 bg-white/[0.03] px-4 py-3 text-xs text-white/75"
        >
          {metadataError}
        </div>
      )}

      {release.version !== UPCOMING_APP_VERSION && (
        <div className="rounded-2xl border border-[#7C5CFF]/30 bg-[#7C5CFF]/8 px-4 py-3 text-xs leading-relaxed text-white/80">
          <span className="font-semibold text-white">Upcoming v{UPCOMING_APP_VERSION}:</span>{" "}
          {release.tag} is the latest published stable installer on GitHub Releases. Atmos v
          {UPCOMING_APP_VERSION} (Alive Motion Artwork, Custom Uninstaller, and A5mos Studio
          release readiness) is currently in final pre-release verification.
        </div>
      )}

      {prerelease && (
        <div className="rounded-3xl border border-amber-400/25 bg-gradient-to-br from-amber-500/10 via-[#0E0E13] to-[#0E0E13] p-6 sm:p-7">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium tracking-wider text-amber-300 uppercase">
                  Preview / Release Candidate · {prerelease.tag}
                </span>
                <span className="rounded-full border border-amber-400/35 bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
                  Prerelease
                </span>
              </div>
              <h2 className="mt-2 text-xl font-semibold tracking-tight text-white">
                Atmos v{prerelease.version} (Test Build)
              </h2>
              <p className="mt-1.5 text-xs text-white/65">
                {prerelease.architecture} · {prerelease.installerFormat} · {prerelease.installerSizeLabel} ·
                Published {prerelease.publishedDate}
              </p>
              <p className="mt-2.5 text-xs leading-relaxed text-amber-100/80">
                Warning: This is a pre-release test build for validating upcoming features and
                Atmos Peach licensing. Beta updates (<code className="text-amber-200">latest-beta.json</code>)
                are separate from stable releases.
              </p>
            </div>

            <div className="flex shrink-0 flex-col gap-2 sm:items-end">
              {prerelease.installerAvailable && prerelease.installerUrl ? (
                <a
                  href={prerelease.installerUrl}
                  download={INSTALLER_FILENAME}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-400/15 px-5 py-2.5 text-xs font-semibold text-amber-100 transition hover:bg-amber-400/25"
                >
                  <Download className="h-4 w-4" />
                  Download Test Build ({prerelease.tag})
                </a>
              ) : (
                <span className="inline-flex items-center justify-center rounded-xl border border-white/12 bg-white/5 px-4 py-2.5 text-xs font-medium text-white/60">
                  Test installer unavailable
                </span>
              )}
              <div className="flex items-center gap-4 text-[11px] font-medium text-white/65">
                {prerelease.checksumsAvailable && prerelease.checksumsUrl && (
                  <a
                    href={prerelease.checksumsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-white hover:underline"
                  >
                    SHA256SUMS.txt
                  </a>
                )}
                <a
                  href={prerelease.releaseUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 hover:text-white"
                >
                  Release Page ({prerelease.tag})
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-amber-400/20 bg-amber-500/8 p-5">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
          <div className="space-y-1 text-sm text-amber-100/85">
            <div className="font-semibold text-amber-200">Windows SmartScreen Notice</div>
            <p className="leading-relaxed text-amber-100/75">
              Initial public builds do not yet carry a Windows Authenticode publisher certificate.
              Windows Defender SmartScreen may prompt before first launch. In-app updates remain
              cryptographically verified via Tauri updater signatures.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="atmos-stage rounded-3xl p-6">
          <h2 className="text-base font-semibold text-white">System Requirements</h2>
          <ul className="mt-3 space-y-2 text-sm text-white/65">
            {release.requirements.map((req) => (
              <li key={req} className="flex gap-2.5">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#7C5CFF]" />
                <span>{req}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="atmos-stage rounded-3xl p-6">
          <h2 className="text-base font-semibold text-white">
            Release Notes ({release.tag})
          </h2>
          <ul className="mt-3 space-y-2 text-sm text-white/65">
            {release.notes.map((note) => (
              <li key={note} className="flex gap-2.5">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#7C5CFF]" />
                <span>{note}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-[#B8A9FF]/20 bg-[#B8A9FF]/[0.045] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-white">First time installing Atmos?</p>
          <p className="mt-1 text-xs text-white/50">Follow the field guide for installation and your first setup.</p>
        </div>
        <a href="/getting-started" className="inline-flex shrink-0 items-center gap-2 text-xs font-semibold text-[#CFC2FF] hover:text-white">Open Getting Started <ExternalLink className="h-3.5 w-3.5" /></a>
      </div>

      <div className="atmos-stage rounded-3xl p-6">
        <div className="flex items-center gap-2 text-base font-semibold text-white">
          <ShieldCheck className="h-5 w-5 text-[#B8A9FF]" />
          SHA-256 Verification
        </div>
        <p className="mt-2 text-sm leading-relaxed text-white/65">
          Compare your downloaded installer against <code className="text-white/85">SHA256SUMS.txt</code>{" "}
          published on the release:
        </p>
        <pre className="mt-3 overflow-x-auto rounded-xl border border-white/8 bg-black/55 p-3.5 text-xs text-white/85">
          {`Get-FileHash .\\${INSTALLER_FILENAME} -Algorithm SHA256`}
        </pre>
        <div className="mt-3 flex flex-wrap gap-5 text-xs font-medium text-[#B8A9FF]">
          {release.checksumsAvailable && release.checksumsUrl ? (
            <a href={release.checksumsUrl} target="_blank" rel="noreferrer" className="hover:underline">
              SHA256SUMS.txt
            </a>
          ) : (
            <span className="text-white/45">SHA256SUMS.txt unavailable</span>
          )}
          <a href={release.releaseUrl} target="_blank" rel="noreferrer" className="hover:underline">
            Release Page ({release.tag})
          </a>
          <span className="text-white/55">
            Updater manifest (latest.json): {release.updaterManifestAvailable ? "Published" : "Not published"}
          </span>
        </div>
      </div>
    </div>
  );
}
