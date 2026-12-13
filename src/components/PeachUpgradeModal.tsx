import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUpRight, Check, KeyRound, Layers3, Palette, RefreshCw, ShieldCheck, Sparkles, Waves, X } from "lucide-react";
import { AtmosMark } from "@/components/AtmosMark";
import { PEACH_EXPLORE_URL } from "@/lib/entitlements";
import { activatePeachLicense, openExternalUrl } from "@/services/tauriBridge";
import type { LicenseState } from "@/types/contracts";
import { normalizePeachLicenseKey } from "@/lib/peachLicenseKey";

interface PeachUpgradeModalProps {
  open: boolean;
  feature?: string;
  onClose: () => void;
  onActivated?: (license: LicenseState) => void;
}

type PeachPurchaseTier = "PEACH_1_DEVICE" | "PEACH_3_DEVICES" | "PEACH_5_DEVICES";

const PEACH_DEVICE_PLANS: ReadonlyArray<{ tier: PeachPurchaseTier; count: 1 | 3 | 5 }> = [
  { tier: "PEACH_1_DEVICE", count: 1 },
  { tier: "PEACH_3_DEVICES", count: 3 },
  { tier: "PEACH_5_DEVICES", count: 5 },
];

const PEACH_BENEFITS = [
  {
    icon: Waves,
    title: "Atmospheres that feel alive",
    description: "Aurora, Pulse and expressive Dreamscapes that move with your music.",
  },
  {
    icon: Layers3,
    title: "A desktop with more depth",
    description: "Spatial widgets, multi-monitor scenes and richer desktop setups.",
  },
  {
    icon: Palette,
    title: "Make it unmistakably yours",
    description: "Theme Studio, custom presets, glass controls and visual tuning.",
  },
] as const;

export function PeachUpgradeModal({ open, feature, onClose, onActivated }: PeachUpgradeModalProps) {
  const [licenseKey, setLicenseKey] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<PeachPurchaseTier>("PEACH_3_DEVICES");
  const selectedDevicePlan = PEACH_DEVICE_PLANS.find((plan) => plan.tier === selectedPlan) ?? PEACH_DEVICE_PLANS[1]!;

  const exploreSelectedPlan = () => {
    const url = new URL(PEACH_EXPLORE_URL);
    url.searchParams.set("tier", selectedPlan);
    void openExternalUrl(url.toString());
  };

  const closeDialog = () => {
    if (submitting) return;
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

  const handleActivate = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = normalizePeachLicenseKey(licenseKey);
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
        setLicenseKey("");
        onClose();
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
    <AnimatePresence>
      {open && (
        <motion.div
          key="peach-upgrade-backdrop"
          initial={{ opacity: 0, filter: "blur(8px)" }}
          animate={{ opacity: 1, filter: "blur(0px)" }}
          exit={{ opacity: 0, filter: "blur(6px)" }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeDialog();
          }}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-[#070509]/92 p-3 sm:p-5"
        >
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-labelledby="peach-upgrade-title"
            initial={{ opacity: 0, y: 24, scale: 0.965, rotateX: 3, filter: "blur(12px)" }}
            animate={{ opacity: 1, y: 0, scale: 1, rotateX: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: 10, scale: 0.985, rotateX: -1, filter: "blur(8px)" }}
            transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
            style={{ transformPerspective: 900, transformOrigin: "50% 35%" }}
            className="relative max-h-[calc(100vh-24px)] w-full max-w-[660px] overflow-y-auto rounded-[28px] border border-[#F2A1C6]/20 bg-[#100B10] text-[#FBF5F8] shadow-[0_40px_120px_rgba(0,0,0,.72),0_0_90px_rgba(218,103,151,.10)] sm:max-h-[calc(100vh-40px)]"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "radial-gradient(ellipse at 82% 12%, rgba(233,120,169,.13), transparent 38%), radial-gradient(ellipse at 12% 88%, rgba(185,94,131,.11), transparent 42%)",
              }}
            >
              <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#F5B3D0]/65 to-transparent" />
            </div>

            <header className="relative flex items-start justify-between gap-5 px-5 pb-5 pt-5 sm:px-8 sm:pt-7">
              <div className="flex min-w-0 items-start gap-3.5">
                <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-[15px] border border-[#F2A1C6]/25 bg-[#F2A1C6]/[0.08] shadow-[0_0_26px_rgba(242,161,198,.12)]">
                  <AtmosMark className="h-[18px] w-[18px]" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#F3A2C4]">Atmos Peach</span>
                    <span className="rounded-full border border-[#F2A1C6]/20 bg-[#F2A1C6]/[0.06] px-2 py-0.5 text-[8px] font-semibold uppercase tracking-[0.13em] text-[#F5B8D2]/80">Lifetime edition</span>
                  </div>
                  <h2 id="peach-upgrade-title" className="mt-2 max-w-[500px] text-[25px] font-semibold leading-[1.04] tracking-[-0.055em] text-white sm:text-[34px]">
                    Upgrade to Atmos Peach
                  </h2>
                  <p className="mt-2 max-w-[470px] text-[11px] leading-[1.7] text-white/50 sm:text-[12px]">
                    Peach brings your atmosphere, widgets and music experience together in one considered desktop.
                  </p>
                  {feature && (
                    <p className="mt-2 text-[9px] text-[#F2A1C6]/75">You reached Peach through {feature}.</p>
                  )}
                </div>
              </div>
              <button
                type="button"
                aria-label="Close upgrade dialog"
                onClick={closeDialog}
                disabled={submitting}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/[0.10] bg-white/[0.035] text-white/50 transition hover:border-[#F2A1C6]/30 hover:bg-[#F2A1C6]/[0.08] hover:text-white disabled:opacity-40"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            <div className="relative grid gap-4 px-5 sm:grid-cols-[1.15fr_.85fr] sm:px-8">
              <div className="py-1">
                <p className="mb-3 text-[9px] font-semibold uppercase tracking-[0.19em] text-white/35">What opens up</p>
                <div className="space-y-0">
                  {PEACH_BENEFITS.map((item, index) => {
                    const Icon = item.icon;
                    return (
                      <motion.div
                        key={item.title}
                        initial={{ opacity: 0, x: -14, filter: "blur(6px)" }}
                        animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
                        transition={{ delay: 0.12 + index * 0.075, duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                        whileHover={{ x: 3 }}
                        className="flex gap-3 border-b border-white/[0.065] py-3.5 first:pt-1 last:border-0"
                      >
                        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#F2A1C6]/15 bg-[#F2A1C6]/[0.07] text-[#F3A5C7]">
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[11.5px] font-semibold tracking-[-0.02em] text-white/90">{item.title}</p>
                          <p className="mt-1 text-[10px] leading-[1.65] text-white/45">{item.description}</p>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
                <div className="mt-3 flex items-center gap-2 text-[9px] text-white/35">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#F1A0C2]/75" />
                  One-time purchase · No recurring subscription
                </div>
              </div>

              <div className="relative flex min-h-[220px] flex-col justify-between overflow-hidden rounded-[22px] border border-[#F2A1C6]/20 bg-[#1B1018] p-4 sm:p-5">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/[0.045] via-transparent to-black/20"
                  style={{
                    background:
                      "radial-gradient(ellipse at 82% 10%, rgba(240,138,183,.16), transparent 48%), radial-gradient(ellipse at 14% 92%, rgba(183,85,127,.14), transparent 52%), linear-gradient(135deg, rgba(255,255,255,.045), transparent 65%)",
                  }}
                />
                <div className="relative flex items-center justify-between">
                  <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#F4A9C9]">PEACH / 01</span>
                  <Sparkles className="h-4 w-4 text-[#F4A9C9]/75" />
                </div>
                <div className="relative py-5">
                  <motion.div
                    aria-hidden="true"
                    animate={{ y: [0, -7, 0], rotate: [0, 2, 0] }}
                    transition={{ duration: 7.5, repeat: Infinity, ease: "easeInOut" }}
                    className="mb-4 flex h-[68px] w-[68px] items-center justify-center rounded-[24px] border border-[#FFD5E5]/35 bg-gradient-to-br from-[#F8C4D9] via-[#E995B8] to-[#B85C83] text-[#321521] shadow-[0_12px_44px_rgba(227,122,164,.22),inset_0_1px_0_rgba(255,255,255,.6)]"
                  >
                    <AtmosMark className="h-8 w-8" />
                  </motion.div>
                  <p className="text-[22px] font-semibold tracking-[-0.06em] text-white">Atmos Peach</p>
                  <p className="mt-1 text-[10px] leading-relaxed text-white/48">The complete Atmos experience, across your devices.</p>
                </div>
                <div className="relative mt-1 border-t border-white/[0.09] pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[9px] font-medium text-white/45">Choose device limit</span>
                    <span className="text-[9px] text-white/35">Windows PCs</span>
                  </div>
                  <div className="mt-2 flex items-center gap-2" role="group" aria-label="Choose Peach device plan">
                    {PEACH_DEVICE_PLANS.map((plan) => {
                      const selected = selectedPlan === plan.tier;
                      return (
                        <motion.button
                          key={plan.tier}
                          type="button"
                          aria-label={`Choose ${plan.count} device plan`}
                          aria-pressed={selected}
                          onClick={() => setSelectedPlan(plan.tier)}
                          whileTap={{ scale: 0.94 }}
                          className={`relative min-w-[42px] overflow-hidden rounded-full border px-3 py-1.5 text-[9px] font-semibold transition ${
                            selected
                              ? "border-[#F5B5D0]/55 text-[#351522]"
                              : "border-[#F2A1C6]/20 bg-[#F2A1C6]/[0.055] text-[#F6BDD4]/75 hover:border-[#F2A1C6]/45"
                          }`}
                        >
                          {selected && (
                            <motion.span
                              layoutId="peach-modal-plan-pill"
                              className="absolute inset-0 rounded-full bg-gradient-to-r from-[#F6C2D7] to-[#E995B8]"
                              transition={{ type: "spring", stiffness: 420, damping: 32 }}
                            />
                          )}
                          <span className="relative">{plan.count}</span>
                        </motion.button>
                      );
                    })}
                    <motion.span
                      key={selectedDevicePlan.count}
                      initial={{ opacity: 0, x: 4 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="ml-auto text-[9px] tabular-nums text-[#F6BDD4]/70"
                    >
                      {selectedDevicePlan.count} device{selectedDevicePlan.count > 1 ? "s" : ""}
                    </motion.span>
                  </div>
                </div>
              </div>
            </div>

            <form onSubmit={(event) => void handleActivate(event)} className="relative mx-5 mt-5 rounded-[18px] border border-white/[0.09] bg-black/25 p-3.5 sm:mx-8 sm:mt-6 sm:p-4">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <label htmlFor="peach-license-key" className="text-[11px] font-semibold text-white/85">Already have a Peach key?</label>
                  <p className="mt-0.5 text-[9px] text-white/38">Activate it here. Your device will be linked securely.</p>
                </div>
                <span className="flex items-center gap-1 text-[8px] font-medium uppercase tracking-[0.12em] text-white/30">
                  <KeyRound className="h-3 w-3" /> License activation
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
                  className="h-11 min-w-0 flex-1 rounded-xl border border-white/[0.11] bg-[#09070A] px-3.5 font-mono text-[10px] tracking-[0.06em] text-white outline-none transition placeholder:text-white/23 focus:border-[#F2A1C6]/55 focus:ring-2 focus:ring-[#F2A1C6]/10 disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#F5B5D0] via-[#EE9BBE] to-[#E07FA8] px-5 text-[10px] font-bold text-[#321521] shadow-[0_8px_24px_rgba(226,115,159,.20)] transition hover:brightness-110 hover:shadow-[0_10px_30px_rgba(226,115,159,.28)] disabled:cursor-wait disabled:opacity-55"
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={submitting ? "verifying" : "activate"}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.14 }}
                      className="inline-flex items-center gap-2"
                    >
                      {submitting ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                      {submitting ? "Verifying…" : "Activate Peach"}
                    </motion.span>
                  </AnimatePresence>
                </button>
              </div>
              {errorMsg && <p role="alert" className="mt-2.5 text-[10px] leading-relaxed text-rose-300">{errorMsg}</p>}
            </form>

            <footer className="relative flex flex-wrap items-center justify-between gap-3 px-5 pb-5 pt-4 sm:px-8 sm:pb-6">
              <p className="text-[9px] text-white/35">Lifetime license · 1, 3 or 5 devices</p>
              <button
                type="button"
                onClick={exploreSelectedPlan}
                className="inline-flex cursor-pointer items-center gap-1.5 text-[10px] font-semibold text-[#F4A7C8] transition hover:text-white"
              >
                Explore {selectedDevicePlan.count}-device plan <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </footer>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
