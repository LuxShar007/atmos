import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Check, KeyRound, Layers, Palette, Sparkles, X } from "lucide-react";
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
    title: "Atmos Peach Visual Suite",
    description:
      "Unlock Notorious, Star Nodes, Fisheye Lens, premium Dreamscapes, and the complete motion collection.",
  },
  {
    icon: Sparkles,
    title: "Album-Aware Motion Art",
    description:
      "Match cover-art colour, run smooth Oil Paint and Retro transitions, and personalise the palette with RGB.",
  },
  {
    icon: Palette,
    title: "Spatial Glass & Dreamscapes",
    description:
      "Explore frosted widgets, layered atmospheres, and cinematic desktop effects.",
  },
  {
    icon: KeyRound,
    title: "Lifetime Multi-Device License",
    description:
      "Choose 1, 3, or 5 Windows devices, with device management and offline grace.",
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
    <motion.div
      initial={{ opacity: 0, backdropFilter: "blur(0px)" }}
      animate={{ opacity: 1, backdropFilter: "blur(18px)" }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      role="dialog"
      aria-modal="true"
      aria-label="Upgrade to Atmos Peach"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/58 p-4 backdrop-blur-2xl"
    >
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.975, filter: "blur(12px)" }}
        animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
        transition={{ type: "spring", stiffness: 310, damping: 28, mass: 0.82 }}
        className="relative w-full max-w-xl overflow-hidden rounded-[30px] border border-[#F4C1CB]/20 bg-[linear-gradient(145deg,rgba(43,31,39,0.72),rgba(13,10,14,0.78))] p-6 text-[#F8F3F4] shadow-[0_34px_110px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,255,255,0.18)] backdrop-blur-3xl">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 left-1/2 h-64 w-[30rem] -translate-x-1/2 rounded-full bg-[#E88EAA]/24 blur-[88px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-36 -left-24 h-64 w-72 rounded-full bg-[#E9A58F]/12 blur-[90px]"
        />

        <button
          type="button"
          aria-label="Close upgrade dialog"
          onClick={onClose}
          className="absolute top-4 right-4 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-white/65 transition-colors hover:bg-white/[0.1] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="relative flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-[#F5C1CB]/30 bg-[#E88EAA]/15">
            <AtmosMark className="h-5 w-5" />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.2em] text-amber-200/90 uppercase">
              <span>Atmos Peach</span>
              {feature && <span className="text-white/45">· {feature}</span>}
            </div>
            <h2 className="text-[20px] font-semibold tracking-tight text-white">
              Unlock the complete desktop experience
            </h2>
          </div>
        </div>

        <div className="relative mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {PEACH_BENEFITS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-white/[0.08] bg-white/[0.035] p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] backdrop-blur-xl"
              >
                <div className="flex items-center gap-2 text-[12px] font-semibold text-white">
                  <Icon className="h-3.5 w-3.5 text-[#F5C1CB]" />
                  <span>{item.title}</span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#9A9AA6]">
                  {item.description}
                </p>
              </div>
            );
          })}
        </div>

        <form onSubmit={(e) => void handleActivate(e)} className="relative mt-5 space-y-2.5">
          <label className="block text-[11px] font-medium text-white/75">
            Already have a Peach license key?
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={licenseKey}
              onChange={(e) => setLicenseKey(e.target.value)}
              placeholder="ATMOS-XXXX-XXXX-XXXX"
              className="min-w-0 flex-1 rounded-xl border border-white/12 bg-black/45 px-3 py-2 font-mono text-[12px] text-white placeholder:text-white/30 outline-none focus:border-[#E88EAA]"
            />
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#F5C1CB]/45 bg-[#E88EAA]/30 px-4 py-2 text-[12px] font-semibold text-white transition-colors hover:bg-[#E88EAA]/45 disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              {submitting ? "Activating..." : "Activate Key"}
            </button>
          </div>
          {statusMsg && <div className="text-[11px] text-emerald-300">{statusMsg}</div>}
          {errorMsg && <div className="text-[11px] text-rose-300">{errorMsg}</div>}
        </form>

        <div className="relative mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-4">
          <span className="text-[11px] text-[#9A9AA6]">
            Instant email delivery · Up to 5 Windows devices
          </span>
          <button
            type="button"
            onClick={() => void openExternalUrl(PEACH_EXPLORE_URL)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#F1A4B7] to-[#E878A8] px-4 py-2 text-[12px] font-semibold text-white shadow-[0_8px_24px_rgba(232,142,170,0.28)] transition-opacity hover:opacity-95"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Get Atmos Peach
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
