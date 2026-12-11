import { useEffect, useState } from "react";
import { ArrowUpRight, Check, KeyRound, Layers3, Palette, Sparkles, ShieldCheck, X } from "lucide-react";
import { motion } from "motion/react";
import { AtmosMark } from "@/components/AtmosMark";
import { PEACH_EXPLORE_URL } from "@/lib/entitlements";
import { activatePeachLicense, openExternalUrl } from "@/services/tauriBridge";
import type { LicenseState } from "@/types/contracts";

interface PeachUpgradeModalProps {
  open: boolean;
  feature?: string;
  onClose: () => void;
  onActivated?: (license: LicenseState) => void;
}

const PEACH_BENEFITS = [
  {
    icon: Layers3,
    title: "A richer desktop",
    description: "Spatial widgets, synced lyrics, scene switching and a more expressive desktop canvas.",
  },
  {
    icon: Sparkles,
    title: "Motion that listens",
    description: "Aurora and Pulse scenes, plus a volumetric Beat-Orbit light that responds to your music.",
  },
  {
    icon: Palette,
    title: "Your visual signature",
    description: "Theme Studio, custom atmosphere presets, glass tuning and multi-monitor experiences.",
  },
  {
    icon: ShieldCheck,
    title: "One license, your devices",
    description: "Choose a 1, 3 or 5-device lifetime license, with offline grace and automatic validation.",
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
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const closeDialog = () => {
    setLicenseKey("");
    setErrorMsg(null);
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting) {
        setLicenseKey("");
        setErrorMsg(null);
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, submitting]);

  if (!open) return null;

  const handleActivate = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = licenseKey.trim();
    if (!trimmed) {
      setErrorMsg("Enter the license key from your Atmos Peach purchase email.");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const license = await activatePeachLicense(trimmed);
      if (
        license.edition === "peach" &&
        (license.status === "activated" || license.status === "offline-grace")
      ) {
        onActivated?.(license);
        closeDialog();
      } else {
        setErrorMsg(license.lastError || "This key could not be activated on this device.");
      }
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : "Activation could not be completed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Unlock Atmos Peach"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) closeDialog();
      }}
      className="fixed inset-0 z-[90] flex items-center justify-center bg-[#050407]/80 p-3 backdrop-blur-xl sm:p-5"
    >
      <motion.section
        initial={{ opacity: 0, y: 18, scale: 0.975, filter: "blur(8px)" }}
        animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
        exit={{ opacity: 0, y: 12, scale: 0.985 }}
        transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
        className="relative max-h-[calc(100vh-24px)] w-full max-w-[590px] overflow-y-auto rounded-[26px] border border-[#F5A2D0]/20 bg-[#100D14] text-[#F8F3F7] shadow-[0_36px_110px_rgba(0,0,0,0.72),0_0_70px_rgba(235,105,176,0.12)] sm:max-h-[calc(100vh-40px)]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-64 opacity-90"
          style={{
            background:
              "radial-gradient(ellipse at 78% 0%, rgba(255,130,196,.24), transparent 54%), radial-gradient(ellipse at 8% 10%, rgba(170,111,255,.16), transparent 52%)",
          }}
        />
        <header className="relative flex items-start justify-between gap-5 px-5 pb-5 pt-5 sm:px-7 sm:pt-7">
          <div className="flex min-w-0 gap-3.5">
            <div className="relative mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#F3A1CF]/30 bg-gradient-to-br from-[#F6A7D2]/20 via-[#B77BFF]/10 to-transparent shadow-[0_0_30px_rgba(240,130,190,.16)]">
              <AtmosMark className="h-[19px] w-[19px]" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#F3A0CD]">
                  Atmos Peach
                </p>
                <span className="rounded-full border border-[#F3A0CD]/20 bg-[#F3A0CD]/[0.08] px-2 py-0.5 text-[9px] font-semibold text-[#F6B9DA]">
                  THE FULL EXPERIENCE
                </span>
              </div>
              <h2 className="mt-2 max-w-[430px] text-[23px] font-semibold leading-[1.08] tracking-[-0.045em] text-white sm:text-[28px]">
                Make your desktop feel like yours.
              </h2>
              <p className="mt-2 max-w-[430px] text-[11px] leading-relaxed text-white/55 sm:text-[12px]">
                A more personal Atmos, with motion, sound and detail working as one.
              </p>
              {feature && (
                <p className="mt-2 text-[10px] text-[#F3A0CD]/80">
                  Requested for: {feature}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            aria-label="Close upgrade dialog"
            onClick={closeDialog}
            disabled={submitting}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.035] text-white/55 transition hover:border-white/20 hover:bg-white/[0.08] hover:text-white disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="relative px-5 sm:px-7">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {PEACH_BENEFITS.map((item, index) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.title}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.05 + index * 0.055, duration: 0.28 }}
                  className="group rounded-2xl border border-white/[0.075] bg-white/[0.028] p-3.5 transition-colors duration-300 hover:border-[#F3A0CD]/25 hover:bg-[#F3A0CD]/[0.045] sm:p-4"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#F3A0CD]/15 bg-[#F3A0CD]/[0.075] text-[#F5A7D0]">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="text-[12px] font-semibold tracking-[-0.02em] text-white/90">
                      {item.title}
                    </span>
                  </div>
                  <p className="mt-2.5 text-[10.5px] leading-[1.65] text-white/48 sm:text-[11px]">
                    {item.description}
                  </p>
                </motion.div>
              );
            })}
          </div>

          <form
            onSubmit={(event) => void handleActivate(event)}
            className="mt-4 rounded-2xl border border-white/[0.085] bg-black/25 p-3.5 sm:p-4"
          >
            <div className="mb-2.5 flex items-center justify-between gap-3">
              <label htmlFor="peach-license-key" className="text-[11px] font-semibold text-white/85">
                Already have a Peach key?
              </label>
              <span className="flex items-center gap-1 text-[9px] text-white/35">
                <KeyRound className="h-3 w-3" />
                Secure activation
              </span>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="peach-license-key"
                type="text"
                autoComplete="off"
                spellCheck={false}
                value={licenseKey}
                onChange={(event) => setLicenseKey(event.target.value)}
                placeholder="ATMOS-XXXX-XXXX-XXXX"
                disabled={submitting}
                className="h-11 min-w-0 flex-1 rounded-xl border border-white/[0.11] bg-[#09080C] px-3.5 font-mono text-[11px] tracking-[0.04em] text-white outline-none transition placeholder:text-white/25 focus:border-[#F3A0CD]/55 focus:ring-2 focus:ring-[#F3A0CD]/10 disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#F2A1CD] via-[#EF8CC3] to-[#C18BFF] px-5 text-[11px] font-bold text-[#23101D] shadow-[0_8px_24px_rgba(230,117,181,.22)] transition duration-300 hover:brightness-110 hover:shadow-[0_10px_30px_rgba(230,117,181,.32)] disabled:cursor-wait disabled:opacity-55"
              >
                <Check className="h-3.5 w-3.5" />
                {submitting ? "Verifying…" : "Activate Peach"}
              </button>
            </div>
            {errorMsg && (
              <p role="alert" className="mt-2.5 text-[10.5px] leading-relaxed text-rose-300">
                {errorMsg}
              </p>
            )}
          </form>
        </div>

        <footer className="relative mt-4 flex flex-col gap-3 border-t border-white/[0.07] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7">
          <div>
            <p className="text-[10px] font-medium text-white/70">Lifetime license · 1, 3 or 5 devices</p>
            <p className="mt-0.5 text-[9px] text-white/35">Instant email delivery · Windows</p>
          </div>
          <button
            type="button"
            onClick={() => void openExternalUrl(PEACH_EXPLORE_URL)}
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 self-start text-[10.5px] font-semibold text-[#F4A5CF] transition hover:text-white sm:self-auto"
          >
            Explore Peach plans
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </footer>
      </motion.section>
    </div>
  );
}
