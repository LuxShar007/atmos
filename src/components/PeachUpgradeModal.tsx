import { useEffect, useState } from "react";
import { ArrowUpRight, Check, KeyRound, Layers, Palette, Sparkles, X } from "lucide-react";
import { AtmosMark } from "@/components/AtmosMark";
import { PEACH_EXPLORE_URL } from "@/lib/entitlements";
import { activatePeachLicense, openExternalUrl } from "@/services/tauriBridge";

interface PeachUpgradeModalProps {
  open: boolean;
  feature?: string;
  onClose: () => void;
  onActivated?: () => void;
}

const PEACH_BENEFITS = [
  {
    icon: Layers,
    title: "Spatial Glass Widgets",
    description:
      "Unlock Weather, Calendar, System Monitor, Battery, Audio Spectrum, Synced Lyrics, and Scene Switcher.",
  },
  {
    icon: Sparkles,
    title: "Beat Orbit Edge Light",
    description:
      "Audio-reactive perimeter light that orbits and pulses around your display in real time.",
  },
  {
    icon: Palette,
    title: "Theme Studio & Presets",
    description:
      "Import, customize, and export declarative Atmos themes with custom glass opacity and typography.",
  },
  {
    icon: KeyRound,
    title: "5-Device Peach License",
    description:
      "One license activates up to 5 Windows devices with offline grace and automatic key validation.",
  },
] as const;

export function PeachUpgradeModal({
  open,
  feature,
  onClose,
  onActivated,
}: PeachUpgradeModalProps) {
  const [licenseKey, setLicenseKey] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = licenseKey.trim();
    if (!trimmed) {
      setErrorMsg("Enter your Atmos Peach license key.");
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const state = await activatePeachLicense(trimmed);
      if (state.edition === "peach") {
        setStatusMsg("Atmos Peach activated on this device.");
        onActivated?.();
        window.setTimeout(() => onClose(), 900);
      } else {
        setErrorMsg(state.lastError || "License key could not be verified.");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Activation failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Upgrade to Atmos Peach"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/72 p-4 backdrop-blur-sm"
    >
      <section className="relative w-full max-w-lg overflow-hidden rounded-[22px] border border-white/[0.11] bg-[#111114] text-[#F3F2F0] shadow-[0_24px_72px_rgba(0,0,0,0.58)]">
        <header className="flex items-start justify-between gap-5 border-b border-white/[0.08] px-6 pb-5 pt-6 sm:px-7">
          <div className="flex min-w-0 items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#D6B2A0]/25 bg-[#D6B2A0]/[0.08]">
              <AtmosMark className="h-[18px] w-[18px]" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#D6B2A0]">
                Atmos / Peach Edition
              </p>
              <h2 className="mt-1.5 text-[21px] font-semibold tracking-[-0.035em] text-white">
                More room to make it yours.
              </h2>
              {feature && (
                <p className="mt-1 text-[11px] text-white/45">
                  Unlocking: {feature}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            aria-label="Close upgrade dialog"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/10 text-white/55 transition-colors hover:bg-white/[0.07] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="px-6 pt-5 sm:px-7">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-white/35">
              Included with Peach
            </p>
            <span className="text-[9px] font-medium tracking-[0.12em] text-white/30">
              01 — 04
            </span>
          </div>
          <div className="divide-y divide-white/[0.075]">
            {PEACH_BENEFITS.map((item, index) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex gap-3.5 py-3.5">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.045] text-[#D6B2A0]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono text-[9px] tabular-nums text-white/25">
                        0{index + 1}
                      </span>
                      <h3 className="text-[12px] font-semibold text-white/90">
                        {item.title}
                      </h3>
                    </div>
                    <p className="mt-1 text-[11px] leading-[1.6] text-white/48">
                      {item.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <form
          onSubmit={(event) => void handleActivate(event)}
          className="mx-6 mb-6 mt-3 rounded-xl border border-white/[0.09] bg-black/20 p-4 sm:mx-7"
        >
          <label className="mb-2 block text-[11px] font-medium text-white/75">
            Already have a Peach license?
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={licenseKey}
              onChange={(event) => setLicenseKey(event.target.value)}
              placeholder="ATMOS-XXXX-XXXX-XXXX"
              className="h-10 min-w-0 flex-1 rounded-lg border border-white/[0.11] bg-[#0C0C0F] px-3 font-mono text-[11px] text-white outline-none transition-colors placeholder:text-white/25 focus:border-[#D6B2A0]/55"
            />
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#D6B2A0] px-4 text-[11px] font-semibold text-[#171311] transition-colors hover:bg-[#E4C3B2] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Check className="h-3.5 w-3.5" />
              {submitting ? "Activating…" : "Activate"}
            </button>
          </div>
          {statusMsg && (
            <p role="status" className="mt-2.5 text-[11px] text-emerald-300">
              {statusMsg}
            </p>
          )}
          {errorMsg && (
            <p role="alert" className="mt-2.5 text-[11px] text-rose-300">
              {errorMsg}
            </p>
          )}
        </form>

        <footer className="flex flex-col gap-3 border-t border-white/[0.08] px-6 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7">
          <p className="text-[10px] leading-relaxed text-white/38">
            One-time license · 1, 3 or 5 Windows devices
          </p>
          <button
            type="button"
            onClick={() => void openExternalUrl(PEACH_EXPLORE_URL)}
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 self-start text-[11px] font-semibold text-[#D6B2A0] transition-colors hover:text-[#F0D2C2] sm:self-auto"
          >
            Explore Atmos Peach
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </footer>
      </section>
    </div>
  );
}