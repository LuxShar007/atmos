import { AlertTriangle, Download, ExternalLink, ShieldCheck } from "lucide-react";
import {
  CHECKSUMS_URL,
  CURRENT_RELEASE,
  LATEST_INSTALLER_URL,
  LATEST_MANIFEST_URL,
  RELEASES_URL,
} from "@/config/release";

export function DownloadPage() {
  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-6 rounded-2xl border border-white/10 bg-[#111115] p-7 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-medium tracking-wider text-[#B8A9FF] uppercase">
            {CURRENT_RELEASE.channel} Release · v{CURRENT_RELEASE.version}
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white">
            Download Atmos for Windows
          </h1>
          <p className="mt-2 text-sm text-white/65">
            {CURRENT_RELEASE.architecture} · {CURRENT_RELEASE.installerFormat} · Released{" "}
            {CURRENT_RELEASE.publishedDate}
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:items-end">
          <a
            href={LATEST_INSTALLER_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#7C5CFF] px-5 py-3 text-sm font-semibold text-white transition hover:brightness-110"
          >
            <Download className="h-4 w-4" />
            Download Installer (.exe)
          </a>
          <a
            href={RELEASES_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-white/65 hover:text-white"
          >
            Previous releases on GitHub
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      <div className="rounded-2xl border border-amber-400/20 bg-amber-500/8 p-5">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
          <div className="space-y-1 text-sm text-amber-100/85">
            <div className="font-semibold text-amber-200">Windows SmartScreen Notice</div>
            <p className="leading-relaxed text-amber-100/75">
              Initial public builds may not yet carry a Windows Authenticode publisher certificate.
              Windows Defender SmartScreen may display an unrecognized app prompt until publisher
              signing is active. In-app updates remain cryptographically verified via Tauri updater
              signatures.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/8 bg-[#111115] p-6">
          <h2 className="text-base font-semibold text-white">System Requirements</h2>
          <ul className="mt-3 space-y-2 text-sm text-white/65">
            {CURRENT_RELEASE.requirements.map((req) => (
              <li key={req} className="flex gap-2.5">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#7C5CFF]" />
                <span>{req}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-white/8 bg-[#111115] p-6">
          <h2 className="text-base font-semibold text-white">Release Notes (v{CURRENT_RELEASE.version})</h2>
          <ul className="mt-3 space-y-2 text-sm text-white/65">
            {CURRENT_RELEASE.notes.map((note) => (
              <li key={note} className="flex gap-2.5">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#7C5CFF]" />
                <span>{note}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="rounded-2xl border border-white/8 bg-[#111115] p-6">
        <div className="flex items-center gap-2 text-base font-semibold text-white">
          <ShieldCheck className="h-5 w-5 text-[#B8A9FF]" />
          Download Verification
        </div>
        <p className="mt-2 text-sm leading-relaxed text-white/65">
          Every GitHub Release publishes <code className="text-white/85">SHA256SUMS.txt</code> and
          the signed Tauri update manifest <code className="text-white/85">latest.json</code>.
          Verify your downloaded installer in PowerShell before running:
        </p>
        <pre className="mt-3 overflow-x-auto rounded-xl border border-white/8 bg-black/50 p-3.5 text-xs text-white/80">
          {`Get-FileHash .\\Atmos_${CURRENT_RELEASE.version}_x64-setup.exe -Algorithm SHA256`}
        </pre>
        <div className="mt-3 flex flex-wrap gap-4 text-xs font-medium text-[#B8A9FF]">
          <a href={CHECKSUMS_URL} target="_blank" rel="noreferrer" className="hover:underline">
            SHA256SUMS.txt
          </a>
          <a href={LATEST_MANIFEST_URL} target="_blank" rel="noreferrer" className="hover:underline">
            latest.json
          </a>
        </div>
      </div>
    </div>
  );
}
