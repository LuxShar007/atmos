import { useState } from "react";
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  KeyRound,
  Laptop2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { GlassSurface } from "@/components/GlassSurface";
import { PEACH_EXPLORE_URL } from "@/lib/entitlements";
import {
  activatePeachLicense,
  deactivatePeachDevice,
  revalidatePeachLicense,
} from "@/services/tauriBridge";
import type { LicenseState, PeachTier } from "@/types/contracts";
import { normalizePeachLicenseKey } from "@/lib/peachLicenseKey";

function formatTierLabel(tier: PeachTier | null | undefined, maxDevices?: number): string {
  switch (tier) {
    case "PEACH_1_DEVICE":
      return "1 device";
    case "PEACH_3_DEVICES":
      return "3 devices";
    case "PEACH_5_DEVICES":
      return "5 devices";
    default:
      return maxDevices === 1 ? "1 device" : maxDevices ? `${maxDevices} devices` : "Atmos Peach";
  }
}

interface LicenseSectionProps {
  license?: LicenseState;
  appVersion?: string;
  onLicenseUpdated?: (next: LicenseState) => void;
  onPeachActivated?: (next: LicenseState) => void;
}

export function LicenseSection({
  license: initialLicense,
  appVersion = "1.1.0",
  onLicenseUpdated,
  onPeachActivated,
}: LicenseSectionProps) {
  const [overrideState, setOverrideState] = useState<{
    base: LicenseState | undefined;
    value: LicenseState;
  } | null>(null);
  const license =
    overrideState && overrideState.base === initialLicense
      ? overrideState.value
      : initialLicense;
  const isPeach =
    license?.edition === "peach" &&
    (license.status === "activated" || license.status === "offline-grace");

  const [licenseKey, setLicenseKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const applyLicense = (next: LicenseState) => {
    setOverrideState({ base: initialLicense, value: next });
    onLicenseUpdated?.(next);
  };

  const handleActivate = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = normalizePeachLicenseKey(licenseKey);
    if (!trimmed) {
      setFeedback({ ok: false, message: "Enter the license key from your Atmos Peach purchase email." });
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const next = await activatePeachLicense(trimmed);
      if (
        next.edition !== "peach" ||
        (next.status !== "activated" && next.status !== "offline-grace")
      ) {
        setFeedback({
          ok: false,
          message: next.lastError || "This key could not be activated on this device.",
        });
        return;
      }
      applyLicense(next);
      setLicenseKey("");
      setFeedback({ ok: true, message: "Atmos Peach is now active on this device." });
      onPeachActivated?.(next);
    } catch (error) {
      setFeedback({
        ok: false,
        message: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDeactivate = async (machineId?: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      const next = await deactivatePeachDevice(machineId);
      applyLicense(next);
      setFeedback({
        ok: true,
        message: machineId ? "Device slot deactivated." : "This device has been deactivated.",
      });
    } catch (error) {
      setFeedback({ ok: false, message: error instanceof Error ? error.message : String(error) });
    } finally {
      setBusy(false);
    }
  };

  const handleRevalidate = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const next = await revalidatePeachLicense();
      applyLicense(next);
      setFeedback({ ok: true, message: "License status refreshed." });
    } catch (error) {
      setFeedback({ ok: false, message: error instanceof Error ? error.message : String(error) });
    } finally {
      setBusy(false);
    }
  };

  const otherSlots = (license?.devices ?? []).filter((device) => !device.isCurrent);
  const maxDevices = Math.max(1, license?.maxDevices ?? 1);
  const activeDevices = Math.min(maxDevices, license?.activatedDevicesCount ?? (isPeach ? 1 : 0));
  const activationPercent = (activeDevices / maxDevices) * 100;
  const isOfflineGrace = license?.status === "offline-grace";

  return (
    <GlassSurface className="relative overflow-hidden p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-4 sm:px-6">
        <div>
          <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-white/35">Account</p>
          <h2 className="mt-1 text-[15px] font-semibold tracking-[-0.03em] text-[var(--atmos-text-primary)]">
            Edition & license
          </h2>
        </div>
        <span className="rounded-full border border-white/[0.09] bg-white/[0.035] px-2.5 py-1 text-[9px] font-medium tabular-nums text-white/40">
          Version {appVersion}
        </span>
      </div>

      {!isPeach ? (
        <div className="p-4 sm:p-6">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.997 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="relative overflow-hidden rounded-[22px] border border-[#F0A0C0]/20 bg-[#120D12] p-5 sm:p-6"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "radial-gradient(ellipse at 84% 10%, rgba(232,140,175,.13), transparent 42%), radial-gradient(ellipse at 28% 96%, rgba(168,95,136,.11), transparent 44%)",
              }}
            >
              <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#F6B4D0]/55 to-transparent" />
            </div>
            <div className="relative grid gap-5 md:grid-cols-[1fr_auto] md:items-end">
              <div className="max-w-[470px]">
                <div className="flex items-center gap-2 text-[9px] font-bold uppercase tracking-[0.22em] text-[#F1A6C5]">
                  <Sparkles className="h-3.5 w-3.5" /> Atmos Peach
                </div>
                <h3 className="mt-3 text-[24px] font-semibold leading-[1.02] tracking-[-0.055em] text-white sm:text-[32px]">
                  Your desktop, fully in bloom.
                </h3>
                <p className="mt-2 max-w-[410px] text-[11px] leading-[1.7] text-white/48">
                  A lifetime edition for richer scenes, spatial tools and a more personal Atmos experience.
                </p>
              </div>
              <a
                href={PEACH_EXPLORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center justify-center gap-2 self-start rounded-xl bg-gradient-to-r from-[#F4B5CF] to-[#E68BAF] px-4 text-[10px] font-bold text-[#311622] shadow-[0_8px_28px_rgba(225,126,164,.18)] transition duration-200 hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0 active:scale-[.98] md:self-auto"
              >
                Explore Peach <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>
            <div className="relative mt-5 grid gap-x-5 gap-y-2 border-t border-white/[0.08] pt-4 sm:grid-cols-2 lg:grid-cols-3">
              {[
                "Aurora and Pulse GPU scenes",
                "Beat-reactive edge lighting",
                "Multi-monitor desktop scenes",
                "Spatial widgets and Theme Studio",
                "Custom atmosphere presets",
                "Offline grace and license validation",
              ].map((item, index) => (
                <motion.div
                  key={item}
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.08 + index * 0.04, duration: 0.22 }}
                  whileHover={{ x: 2 }}
                  className="flex items-start gap-2 text-[10px] leading-[1.55] text-white/65"
                >
                  <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-[#F0A2C2]" />
                  {item}
                </motion.div>
              ))}
            </div>
          </motion.div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 px-1">
            <div>
              <p className="text-[11px] font-semibold text-white/80">Already have a Peach key?</p>
              <p className="mt-0.5 text-[9px] text-white/38">Use the key from your purchase email to activate this device.</p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[9px] text-white/35">
              <ShieldCheck className="h-3.5 w-3.5 text-[#EFA1C2]/70" /> Secure device activation
            </span>
          </div>

          <form onSubmit={(event) => void handleActivate(event)} className="mt-3 flex flex-col gap-2 sm:flex-row">
            <div className="relative min-w-0 flex-1">
              <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/30" />
              <input
                type="text"
                aria-label="Atmos Peach license key"
                autoComplete="off"
                spellCheck={false}
                placeholder="ATMOS-XXXX-XXXX-XXXX"
                value={licenseKey}
                onChange={(event) => setLicenseKey(event.target.value)}
                disabled={busy}
                className="h-11 w-full rounded-xl border border-white/[0.10] bg-[#08070A] pl-10 pr-3.5 font-mono text-[10px] tracking-[0.055em] text-white outline-none transition placeholder:text-white/24 focus:border-[#F0A0C0]/55 focus:ring-2 focus:ring-[#F0A0C0]/10 disabled:opacity-50"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#F1A3C4]/25 bg-[#EFA0BF]/[0.12] px-5 text-[10px] font-semibold text-[#F7C3D8] transition hover:border-[#F1A3C4]/45 hover:bg-[#EFA0BF]/[0.19] disabled:cursor-wait disabled:opacity-50"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={busy ? "verifying" : "activate"}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.14 }}
                  className="inline-flex items-center gap-2"
                >
                  {busy ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                  {busy ? "Verifying…" : "Activate Peach"}
                </motion.span>
              </AnimatePresence>
            </button>
          </form>
          <p className="mt-3 px-1 text-[9px] text-white/30">Atmos Free remains available forever. Peach is a one-time purchase, not a subscription.</p>
        </div>
      ) : (
        <div className="p-4 sm:p-6">
          <div className="relative overflow-hidden rounded-[22px] border border-[#F0A0C0]/22 bg-[#140D13] p-5 sm:p-6">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0">
              <div className="absolute -right-20 -top-28 h-72 w-72 rounded-full bg-[#E88CAF]/[0.14] blur-[84px]" />
              <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#F6B4D0]/55 to-transparent" />
            </div>
            <div className="relative flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <motion.div
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 220, damping: 18 }}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[15px] border border-[#F5B6D1]/30 bg-gradient-to-br from-[#F6C5D9] to-[#DF8EAE] text-[#341824] shadow-[0_8px_26px_rgba(226,135,171,.18)]"
                >
                  <Check className="h-5 w-5" />
                </motion.div>
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#F0A3C2]">Peach edition</p>
                  <h3 className="mt-1 text-[21px] font-semibold tracking-[-0.05em] text-white">You’re all set.</h3>
                  <p className="mt-1 text-[10px] text-white/48">
                    {isOfflineGrace && license?.offlineGraceRemainingDays != null
                      ? `Offline grace · ${license.offlineGraceRemainingDays} days remaining`
                      : "Atmos Peach is active on this device."}
                  </p>
                </div>
              </div>
              <span className="rounded-full border border-[#F0A0C0]/25 bg-[#F0A0C0]/[0.09] px-3 py-1.5 text-[9px] font-semibold text-[#F5BDD2]">
                {formatTierLabel(license?.tier, license?.maxDevices)} · Lifetime
              </span>
            </div>

            <div className="relative mt-6">
              <div className="mb-2 flex items-center justify-between text-[9px] text-white/45">
                <span>Device activations</span>
                <span className="font-mono tabular-nums text-white/75">{activeDevices} / {maxDevices}</span>
              </div>
              <div className="h-[5px] overflow-hidden rounded-full bg-white/[0.09]">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${activationPercent}%` }}
                  transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full rounded-full bg-gradient-to-r from-[#F5B6D0] via-[#E997B8] to-[#CB85A5]"
                />
              </div>
            </div>
          </div>

          <div className="mt-4 overflow-hidden rounded-[18px] border border-white/[0.075] bg-white/[0.018]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-4 py-3.5">
              <div className="flex items-center gap-2.5">
                <Laptop2 className="h-4 w-4 text-[#F0A2C2]" />
                <div>
                  <p className="text-[10px] font-semibold text-white/85">This device</p>
                  <p className="mt-0.5 text-[9px] text-white/38">{license?.currentDevice?.name ?? "Windows PC"} · {license?.currentDevice?.platform ?? "Windows"}</p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Deactivate this device"
                disabled={busy}
                onClick={() => void handleDeactivate()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.10] px-3 py-1.5 text-[9px] font-medium text-white/55 transition hover:border-rose-300/25 hover:bg-rose-400/[0.06] hover:text-rose-200 disabled:opacity-40"
              >
                <X className="h-3 w-3" /> Deactivate
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5">
              <div>
                <p className="text-[9px] font-semibold uppercase tracking-[0.13em] text-white/35">License key</p>
                <p className="mt-1 font-mono text-[10px] tracking-[0.06em] text-white/80">{license?.licenseKeyMasked ?? "PEACH-****"}</p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRevalidate()}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[9px] font-medium text-white/45 transition hover:bg-white/[0.05] hover:text-[#F4B2CD] disabled:opacity-40"
              >
                <RefreshCw className="h-3 w-3" /> Revalidate
              </button>
            </div>
          </div>

          {otherSlots.length > 0 && (
            <div className="mt-3 rounded-[18px] border border-white/[0.075] bg-white/[0.018] p-4">
              <div className="mb-2 text-[9px] font-semibold uppercase tracking-[0.14em] text-white/38">Other activated devices</div>
              <div className="space-y-2.5">
                {otherSlots.map((slot) => (
                  <div key={slot.id} className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-[10px] font-medium text-white/75">{slot.name}</p>
                      <p className="mt-0.5 font-mono text-[8px] text-white/32">{slot.fingerprintShort}</p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDeactivate(slot.id)}
                      className="shrink-0 rounded-lg border border-white/[0.09] px-2.5 py-1.5 text-[8px] text-white/45 transition hover:border-rose-300/25 hover:text-rose-200 disabled:opacity-40"
                    >
                      Deactivate
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <AnimatePresence>
        {feedback && (
          <motion.div
            key={feedback.message}
            role={feedback.ok ? "status" : "alert"}
            initial={{ opacity: 0, y: 7, height: 0 }}
            animate={{ opacity: 1, y: 0, height: "auto" }}
            exit={{ opacity: 0, y: -5, height: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className={`mx-4 mb-4 flex items-start gap-2 overflow-hidden rounded-xl border px-3.5 py-2.5 text-[10px] leading-relaxed sm:mx-6 ${
              feedback.ok
                ? "border-[#F0A0C0]/20 bg-[#F0A0C0]/[0.06] text-[#F6BED3]"
                : "border-rose-400/20 bg-rose-400/[0.06] text-rose-200"
            }`}
          >
            {feedback.ok ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
            {feedback.message}
          </motion.div>
        )}
      </AnimatePresence>
    </GlassSurface>
  );
}
