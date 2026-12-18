import { Check, Layers, Monitor, ShieldCheck } from "lucide-react";
import {
  AtmosBubbleButton,
  AtmosBubbleSurface,
  AtmosChromaticCta,
  AtmosScreenshotImage,
  AtmosStatusBadge,
  AtmosWindowsGlassMark,
} from "@/components/AtmosUI";
import { ATMOS_SCREENSHOT_BY_ID, WINDOWS_INSTALL_CONFIG } from "@/config/atmosMedia";
import type { PublishedReleaseInfo } from "@/config/release";
import type { ReleaseMetadataStatus } from "@/services/releaseService";
import type { WebsiteRoute } from "@/pages/HomePage";

interface DownloadPageProps {
  release: PublishedReleaseInfo;
  prerelease?: PublishedReleaseInfo | null;
  metadataStatus: ReleaseMetadataStatus;
  metadataError: string | null;
  onRefreshMetadata: () => void;
  onNavigate?: (route: WebsiteRoute) => void;
}

export function DownloadPage({ release, onNavigate }: DownloadPageProps) {
  return (
    <div className="space-y-12 pb-12">
      <section className="grid items-center gap-10 py-4 lg:grid-cols-[0.95fr_1.05fr]">
        <AtmosWindowsGlassMark height={320} />

        <div>
          <AtmosStatusBadge label={WINDOWS_INSTALL_CONFIG.statusLabel} finish="silver" />
          <h1 className="atmos-editorial-heading mt-5">
            {WINDOWS_INSTALL_CONFIG.headline}
          </h1>
          <p className="mt-3 text-lg font-medium text-[#D5CAFF]">
            {WINDOWS_INSTALL_CONFIG.statusLabel}
          </p>
          <p className="atmos-editorial-sub mt-3 max-w-xl">
            The public Windows installer is not published yet. We are preparing the official
            Windows distribution channel and will make{" "}
            <span className="text-white">{WINDOWS_INSTALL_CONFIG.ctaLabel}</span> live right here
            as soon as distribution opens.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <AtmosChromaticCta
              disabled
              aria-disabled="true"
              title="Atmos for Windows is coming soon"
              className="px-6 py-3 text-sm opacity-80"
            >
              {WINDOWS_INSTALL_CONFIG.ctaLabel} · {WINDOWS_INSTALL_CONFIG.statusLabel}
            </AtmosChromaticCta>

            {onNavigate && (
              <AtmosBubbleButton
                type="button"
                onClick={() => onNavigate("peach")}
                className="px-5 py-3 text-xs font-semibold text-white"
              >
                Explore Atmos Peach
              </AtmosBubbleButton>
            )}
          </div>
        </div>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <AtmosBubbleSurface className="rounded-3xl p-6 sm:p-7">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-white">
            <Monitor className="h-4 w-4 text-[#D5CAFF]" />
            System Requirements
          </div>
          <ul className="mt-4 space-y-2.5 text-sm text-white/75">
            {release.requirements.map((req) => (
              <li key={req} className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#8065FF]" />
                <span>{req}</span>
              </li>
            ))}
          </ul>
        </AtmosBubbleSurface>

        <AtmosBubbleSurface className="rounded-3xl p-6 sm:p-7">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-white">
            <Layers className="h-4 w-4 text-[#D5CAFF]" />
            What&apos;s Included on Windows
          </div>
          <ul className="mt-4 space-y-2.5 text-sm text-white/75">
            {release.notes.map((note) => (
              <li key={note} className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#D5CAFF]" />
                <span>{note}</span>
              </li>
            ))}
          </ul>
        </AtmosBubbleSurface>
      </div>

      <AtmosBubbleSurface className="overflow-hidden rounded-3xl p-6 sm:p-7">
        <div className="grid items-center gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="overflow-hidden rounded-2xl border border-white/10">
            <AtmosScreenshotImage screenshot={ATMOS_SCREENSHOT_BY_ID.home} />
          </div>
          <div className="space-y-2.5">
            <span className="text-[11px] font-semibold tracking-wider text-[#B8A9FF] uppercase">
              Desktop Application Preview
            </span>
            <h2 className="text-xl font-semibold text-white">
              Inside Atmos for Windows 10 &amp; 11
            </h2>
            <p className="text-sm leading-relaxed text-white/70">
              Native Windows window shell with live Drift atmospheric backdrop, Spotify GSMTC
              playback transport, Quick Controls, and the floating Crystal Orb companion.
            </p>
          </div>
        </div>
      </AtmosBubbleSurface>
    </div>
  );
}
