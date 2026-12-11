import { useState } from "react";
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Crown,
  KeyRound,
  Laptop2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { motion } from "motion/react";
import { GlassSurface } from "@/components/GlassSurface";
import { PEACH_EXPLORE_URL } from "@/lib/entitlements";
import {
  activatePeachLicense,
  deactivatePeachDevice,
  revalidatePeachLicense,
} from "@/services/tauriBridge";
import type { LicenseState, PeachTier } from "@/types/contracts";

function formatTierLabel(tier: PeachTier | null | undefined, maxDevices?: number): string {
  switch (tier) {
    case "PEACH_1_DEVICE":
      return "1 Device";
    case "PEACH_3_DEVICES":
      return "3 Devices";
    case "PEACH_5_DEVICES":
      return "5 Devices";
    default:
      return maxDevices === 1 ? "1 Device" : maxDevices ? `${maxDevices} Devices` : "Atmos Peach";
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
    const trimmed = licenseKey.trim();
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
  const activeDevices = Math.min(maxDevices, license?.activatedDevicesCount ?? 1);
  const activationPercent = (activeDevices / maxDevices) * 100;

  return (
    <GlassSurface className="relative overflow-hidden p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-4">
        <div>
          <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-white/35">
            Your account
          </p>
          <h2 className="mt-1 text-[15px] font-semibold tracking-[-0.03em] text-[var(--atmos-text-primary)]">
            License & edition
          </h2>
        </div>
        <span className="rounded-full border border-white/[0.09] bg-white/[0.035] px-2.5 py-1 text-[9px] font-medium text-white/45">
          Atmos v{appVersion}
        </span>
      </div>

      {!isPeach ? (
        <div className="p-4 sm:p-5">
          <div className="grid gap-3 lg:grid-cols-[0.8fr_1.2fr]">
            <div className="flex flex-col justify-between rounded-2xl border border-white/[0.075] bg-white/[0.025] p-4">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <div className="text-[13px] font-semibold text-white/85">Atmos Free</div>
                  <span className="text-[9px] font-medium text-white/35">Included</span>
                </div>
                <p className="mt-1 text-[10.5px] text-white/42">A complete place to begin.</p>
                <ul className="mt-4 space-y-2.5 text-[10.5px] leading-relaxed text-white/56">
                  <li className="flex gap-2"><Check className="mt-0.5 h-3 w-3 shrink-0 text-white/35" /> Drift, Still and Focus scenes</li>
                  <li className="flex gap-2"><Check className="mt-0.5 h-3 w-3 shrink-0 text-white/35" /> Core desktop widgets and focus timer</li>
                  <li className="flex gap-2"><Check className="mt-0.5 h-3 w-3 shrink-0 text-white/35" /> Synced lyrics, fonts and placement</li>
                </ul>
              </div>
              <p className="mt-5 text-[9px] text-white/28">Free forever. No subscription.</p>
            </div>

            <div className="relative isolate overflow-hidden rounded-2xl border border-[#F3A0CD]/25 bg-[#17101A] p-4 shadow-[0_12px_40px_rgba(0,0,0,.2)]">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -z-10 opacity-90"
                style={{
                  background:
                    "radial-gradient(ellipse at 92% 0%, rgba(244,139,196,.20), transparent 55%), radial-gradient(ellipse at 15% 100%, rgba(167,113,255,.13), transparent 58%)",
                }}
              />
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#F3A0CD]/25 bg-[#F3A0CD]/10 text-[#F4A3CE]">
                    <Crown className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="text-[13px] font-semibold tracking-[-0.02em] text-white">Atmos Peach</div>
                    <div className="text-[9px] text-[#E6A3C8]/65">The complete desktop experience</div>
                  </div>
                </div>
                <span className="rounded-full border border-[#F3A0CD]/25 bg-[#F3A0CD]/10 px-2 py-1 text-[9px] font-semibold text-[#F4B6D6]">
                  LIFETIME
                </span>
              </div>

              <div className="mt-4 grid gap-x-4 gap-y-2.5 sm:grid-cols-2">
                {[
                  "Aurora and Pulse GPU scenes",
                  "Volumetric Beat-Orbit lighting",
                  "Multi-monitor and EQ controls",
                  "Pro widgets and Theme Studio",
                  "Custom atmosphere presets",
                  "Offline grace and key validation",
                ].map((item) => (
                  <div key={item} className="flex items-start gap-2 text-[10px] leading-relaxed text-white/65">
                    <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-[#F1A2CB]" />
                    {item}
                  </div>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-3">
                <p className="text-[9px] text-white/42">Choose a 1, 3 or 5 Windows-device license.</p>
                <a
                  href={PEACH_EXPLORE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-[#F4A5CF] transition hover:text-white"
                >
                  Explore Peach <ArrowUpRight className="h-3 w-3" />
                </a>
              </div>
            </div>
          </div>

          <form
            onSubmit={(event) => void handleActivate(event)}
            className="mt-3.5 rounded-2xl border border-white/[0.08] bg-black/20 p-3.5 sm:p-4"
          >
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold text-white/82">Already purchased Peach?</p>
                <p className="mt-0.5 text-[9px] text-white/38">Enter the license key from your confirmation email.</p>
              </div>
              <span className="flex items-center gap-1 text-[9px] text-white/35">
                <ShieldCheck className="h-3 w-3" /> Secure activation
              </span>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                aria-label="Atmos Peach license key"
                autoComplete="off"
                spellCheck={false}
                placeholder="ATMOS-XXXX-XXXX-XXXX"
                value={licenseKey}
                onChange={(event) => setLicenseKey(event.target.value)}
                disabled={busy}
                className="h-10 min-w-0 flex-1 rounded-xl border border-white/[0.11] bg-[#09080C] px-3.5 font-mono text-[10.5px] tracking-[0.04em] text-white outline-none transition placeholder:text-white/26 focus:border-[#F3A0CD]/55 focus:ring-2 focus:ring-[#F3A0CD]/10 disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={busy}
                className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#F2A1CD] to-[#C18BFF] px-5 text-[10.5px] font-bold text-[#25121F] shadow-[0_6px_20px_rgba(230,117,181,.18)] transition hover:brightness-110 disabled:cursor-wait disabled:opacity-50"
              >
                <KeyRound className="h-3.5 w-3.5" />
                {busy ? "Verifying…" : "Activate Peach"}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="space-y-3.5 p-4 sm:p-5">
          <div className="relative overflow-hidden rounded-2xl border border-[#F3A0CD]/25 bg-[#17101A] p-4">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-90"
              style={{ background: "radial-gradient(ellipse at 90% 0%, rgba(244,139,196,.18), transparent 58%)" }}
            />
            <div className="relative flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F3A0CD]/12 text-[#F4A5CF]">
                  <Check className="h-4 w-4" />
                </span>
                <div>
                  <div className="text-[13px] font-semibold text-white">Atmos Peach is active</div>
                  <div className="mt-0.5 text-[10px] text-white/48">
                    {license?.status === "offline-grace" && license.offlineGraceRemainingDays != null
                      ? `Offline grace · ${license.offlineGraceRemainingDays} days remaining`
                      : "Your desktop experience is fully unlocked."}
                  </div>
                </div>
              </div>
              <span className="rounded-full border border-[#F3A0CD]/25 bg-[#F3A0CD]/10 px-2.5 py-1 text-[9px] font-semibold text-[#F4B6D6]">
                {formatTierLabel(license?.tier, license?.maxDevices)}
              </span>
            </div>
            <div className="relative mt-4">
              <div className="mb-1.5 flex items-center justify-between text-[9px] text-white/48">
                <span>Device activations</span>
                <span className="tabular-nums text-white/76">{activeDevices} of {maxDevices}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.09]">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${activationPercent}%` }}
                  transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full rounded-full bg-gradient-to-r from-[#F2A1CD] to-[#C18BFF]"
                />
              </div>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-2xl border border-white/[0.075] bg-white/[0.025] p-4">
              <div className="flex items-center gap-2 text-[9px] font-semibold uppercase tracking-[0.15em] text-white/38">
                <Laptop2 className="h-3.5 w-3.5" /> This device
              </div>
              <div className="mt-2 text-[12px] font-semibold text-white/88">
                {license?.currentDevice?.name ?? "Windows PC"}
              </div>
              <div className="mt-1 font-mono text-[9px] text-white/35">
                ID {license?.currentDevice?.fingerprintShort ?? "local"}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDeactivate()}
                className="mt-4 rounded-lg border border-white/[0.1] bg-white/[0.035] px-3 py-1.5 text-[9.5px] font-medium text-white/60 transition hover:border-rose-300/25 hover:bg-rose-400/[0.07] hover:text-rose-200 disabled:opacity-40"
              >
                Deactivate this device
              </button>
            </div>

            <div className="rounded-2xl border border-white/[0.075] bg-white/[0.025] p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[9px] font-semibold uppercase tracking-[0.15em] text-white/38">License key</div>
                <span className="flex items-center gap-1 text-[9px] text-white/35">
                  <KeyRound className="h-3 w-3" /> Masked
                </span>
              </div>
              <div className="mt-2 font-mono text-[11px] tracking-[0.04em] text-white/80">
                {license?.licenseKeyMasked ?? "PEACH-****"}
              </div>
              {otherSlots.length > 0 ? (
                <div className="mt-3 space-y-2 border-t border-white/[0.07] pt-2.5">
                  {otherSlots.map((slot) => (
                    <div key={slot.id} className="flex items-center justify-between gap-2 text-[9.5px]">
                      <span className="truncate text-white/48">{slot.name} · {slot.fingerprintShort}</span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDeactivate(slot.id)}
                        className="shrink-0 text-[#F2A2CD] transition hover:text-white disabled:opacity-40"
                      >
                        Deactivate
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2.5 text-[9px] leading-relaxed text-white/38">
                  {maxDevices <= 1
                    ? "Deactivate this device before transferring the license."
                    : `${Math.max(0, maxDevices - activeDevices)} activation slot(s) available.`}
                </p>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRevalidate()}
                className="mt-3 inline-flex items-center gap-1.5 text-[9.5px] font-medium text-white/55 transition hover:text-[#F4A5CF] disabled:opacity-40"
              >
                <RefreshCw className="h-3 w-3" /> Revalidate license
              </button>
            </div>
          </div>
        </div>
      )}

      {feedback && (
        <div
          role={feedback.ok ? "status" : "alert"}
          className={`mx-4 mb-4 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-[10px] leading-relaxed sm:mx-5 ${feedback.ok
            ? "border-[#F3A0CD]/20 bg-[#F3A0CD]/[0.06] text-[#F6B9D9]"
            : "border-rose-400/20 bg-rose-400/[0.06] text-rose-200"}`}
        >
          {feedback.ok ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
          {feedback.message}
        </div>
      )}
    </GlassSurface>
  );
}
