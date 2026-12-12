import { useState } from "react";
import {
  Activity,
  ArrowUpRight,
  BadgeCheck,
  Check,
  CircleDot,
  KeyRound,
  Layers3,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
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
}

const PEACH_FEATURES: ReadonlyArray<{
  icon: LucideIcon;
  title: string;
  detail: string;
}> = [
  { icon: Sparkles, title: "Premium scenes", detail: "Aurora · Pulse · Notorious" },
  { icon: Activity, title: "Reactive lighting", detail: "Beat-Orbit · audio response" },
  { icon: Monitor, title: "Multi-monitor", detail: "Atmospheres across displays" },
  { icon: Layers3, title: "Pro workspace", detail: "Widgets · EQ · Theme Studio" },
];

export function LicenseSection({
  license: initialLicense,
  appVersion = "1.1.0",
  onLicenseUpdated,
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

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = licenseKey.trim();
    if (!trimmed) {
      setFeedback({ ok: false, message: "Enter your Atmos Peach license key." });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const next = await activatePeachLicense(trimmed);
      applyLicense(next);
      setLicenseKey("");
      setFeedback({ ok: true, message: "Atmos Peach activated on this Windows device." });
    } catch (err) {
      setFeedback({
        ok: false,
        message: err instanceof Error ? err.message : String(err),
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
        message: machineId
          ? "Device slot deactivated."
          : "This device has been deactivated.",
      });
    } catch (err) {
      setFeedback({
        ok: false,
        message: err instanceof Error ? err.message : String(err),
      });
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
    } catch (err) {
      setFeedback({
        ok: false,
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const otherSlots = (license?.devices ?? []).filter((device) => !device.isCurrent);
  const activatedCount = license?.activatedDevicesCount ?? 1;
  const maxDevices = license?.maxDevices ?? 1;
  const deviceUsage = Math.min(100, (activatedCount / Math.max(1, maxDevices)) * 100);

  return (
    <GlassSurface className="relative overflow-hidden p-0">
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#F5C1CB]/20 bg-[#E88EAA]/[0.09] text-[#F5C1CB]">
            <KeyRound className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-white/40">
              Account & licensing
            </div>
            <h2 className="mt-0.5 text-[15px] font-semibold tracking-tight text-white">
              Your Atmos edition
            </h2>
          </div>
        </div>
        <span className="shrink-0 rounded-full border border-white/[0.09] bg-white/[0.035] px-2.5 py-1 text-[10px] font-medium tracking-wide text-white/55">
          v{appVersion}
        </span>
      </div>

      {!isPeach ? (
        <div className="space-y-3 p-4 sm:p-5">
          <section className="relative isolate overflow-hidden rounded-[22px] border border-[#E88EAA]/25 bg-[linear-gradient(125deg,rgba(83,47,66,0.44),rgba(28,20,29,0.88)_52%,rgba(18,17,23,0.96))]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-[#E88EAA]/20 blur-[78px]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-28 left-1/3 h-48 w-64 rounded-full bg-[#B58AFF]/[0.09] blur-[76px]"
            />
            <div className="relative p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F5C1CB]/25 bg-[#E88EAA]/[0.10] px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.18em] text-[#F5C1CB]">
                  <CircleDot className="h-3 w-3" />
                  Atmos Peach
                </span>
                <span className="text-[10px] text-white/40">Lifetime edition</span>
              </div>

              <div className="mt-4 flex items-start gap-4">
                <div className="min-w-0 flex-1">
                  <h3 className="max-w-[28rem] text-[clamp(21px,3vw,30px)] font-semibold leading-[1.08] tracking-[-0.045em] text-white">
                    Make your desktop feel alive.
                  </h3>
                  <p className="mt-2 max-w-lg text-[12px] leading-relaxed text-white/55">
                    A richer Atmos experience, with reactive scenes, spatial lighting and a more
                    expressive desktop workspace.
                  </p>
                </div>
                <div
                  aria-hidden="true"
                  className="relative mt-1 hidden h-[88px] w-[88px] shrink-0 items-center justify-center rounded-full border border-[#F5C1CB]/25 bg-[radial-gradient(circle_at_36%_28%,rgba(255,238,243,0.9),rgba(232,142,170,0.52)_18%,rgba(141,83,120,0.36)_46%,rgba(25,19,29,0.12)_72%)] shadow-[0_0_48px_rgba(232,142,170,0.18),inset_0_0_26px_rgba(255,255,255,0.18)] sm:flex"
                >
                  <div className="absolute inset-[10px] rounded-full border border-white/20" />
                  <Sparkles className="h-7 w-7 text-white/90 drop-shadow-[0_0_12px_rgba(255,224,234,0.8)]" />
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {PEACH_FEATURES.map(({ icon: Icon, title, detail }) => (
                  <div
                    key={title}
                    className="flex min-w-0 items-center gap-2.5 rounded-xl border border-white/[0.075] bg-black/[0.16] px-3 py-2.5 backdrop-blur-xl"
                  >
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#E88EAA]/[0.12] text-[#F5C1CB]">
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-white/90">{title}</div>
                      <div className="mt-0.5 truncate text-[10px] text-white/45">{detail}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <a
                  href={PEACH_EXPLORE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group inline-flex items-center gap-2 rounded-xl bg-[#E88EAA] px-4 py-2.5 text-[11px] font-semibold text-[#24151D] shadow-[0_8px_24px_rgba(232,142,170,0.18)] transition duration-200 hover:-translate-y-0.5 hover:bg-[#F3A8BE] hover:shadow-[0_12px_30px_rgba(232,142,170,0.26)]"
                >
                  Explore Atmos Peach
                  <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </a>
                <span className="text-[10px] text-white/45">
                  1, 3 or 5 Windows devices · Lifetime license
                </span>
              </div>
            </div>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.055] text-white/55">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-white/85">Atmos Free</div>
                <div className="mt-0.5 text-[10px] text-white/40">
                  Drift, Still & Focus · Core widgets · Synced lyrics
                </div>
              </div>
            </div>
            <span className="shrink-0 text-[10px] font-medium text-white/40">Free forever.</span>
          </div>

          <form
            onSubmit={(e) => void handleActivate(e)}
            className="rounded-2xl border border-white/[0.08] bg-black/[0.22] p-3.5"
          >
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="atmos-peach-license-key" className="text-[11px] font-semibold text-white/80">
                Already have a Peach key?
              </label>
              <span className="text-[9px] uppercase tracking-[0.14em] text-white/35">
                Secure device activation
              </span>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-white/[0.09] bg-white/[0.035] px-3.5 transition-colors focus-within:border-[#E88EAA]/55 focus-within:bg-white/[0.055]">
                <KeyRound className="h-3.5 w-3.5 shrink-0 text-[#F5C1CB]/65" />
                <input
                  id="atmos-peach-license-key"
                  type="text"
                  aria-label="Atmos Peach license key"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="ATMOS-XXXX-XXXX-XXXX"
                  value={licenseKey}
                  onChange={(e) => setLicenseKey(e.target.value)}
                  disabled={busy}
                  className="min-w-0 flex-1 bg-transparent py-2.5 font-mono text-[11px] tracking-[0.06em] text-white outline-none placeholder:font-sans placeholder:tracking-normal placeholder:text-white/30 disabled:opacity-50"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-[#F5C1CB]/25 bg-[#E88EAA]/[0.13] px-5 py-2.5 text-[11px] font-semibold text-[#F8DCE4] transition duration-200 hover:border-[#F5C1CB]/45 hover:bg-[#E88EAA]/[0.22] disabled:cursor-wait disabled:opacity-50"
              >
                {busy ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                {busy ? "Activating" : "Activate"}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="space-y-3 p-4 sm:p-5">
          <section className="relative isolate overflow-hidden rounded-[22px] border border-[#E88EAA]/30 bg-[linear-gradient(125deg,rgba(83,47,66,0.42),rgba(28,20,29,0.86)_52%,rgba(18,17,23,0.96))] p-4 sm:p-5">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-[#E88EAA]/20 blur-[78px]"
            />
            <div className="relative flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/20 bg-emerald-300/[0.08] px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.17em] text-emerald-200">
                  <BadgeCheck className="h-3 w-3" />
                  License active
                </div>
                <h3 className="mt-3 text-[25px] font-semibold tracking-[-0.04em] text-white">
                  Atmos Peach — Activated
                </h3>
                <div className="mt-1 text-[11px] text-white/55">
                  {license?.status === "offline-grace" && license.offlineGraceRemainingDays != null
                    ? `Tier: ${formatTierLabel(license?.tier, license?.maxDevices)} · Offline grace · ${license.offlineGraceRemainingDays} days remaining`
                    : `Tier: ${formatTierLabel(license?.tier, license?.maxDevices)}`}
                </div>
              </div>
              <div className="min-w-[116px] rounded-2xl border border-white/[0.09] bg-black/[0.18] px-3.5 py-3 text-right backdrop-blur-xl">
                <div className="text-[22px] font-semibold tracking-tight text-white tabular-nums">
                  {activatedCount}<span className="text-white/35">/{maxDevices}</span>
                </div>
                <div className="text-[9px] uppercase tracking-[0.15em] text-white/40">
                  {activatedCount} of {maxDevices} devices
                </div>
              </div>
            </div>
            <div className="relative mt-5">
              <div className="mb-2 flex items-center justify-between text-[10px] text-white/50">
                <span>Device activations</span>
                <span>{Math.max(0, maxDevices - activatedCount)} slots available</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-black/35">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#D97C9D] via-[#F5C1CB] to-[#D9A7FF] shadow-[0_0_14px_rgba(232,142,170,0.42)] transition-[width] duration-500"
                  style={{ width: `${deviceUsage}%` }}
                />
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <section className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4">
              <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.15em] text-white/45">
                <Monitor className="h-3.5 w-3.5" />
                This device
              </div>
              <div className="mt-3 text-[13px] font-semibold text-white">
                {license?.currentDevice.name ?? "Windows PC"}
              </div>
              <div className="mt-1 font-mono text-[10px] text-white/40">
                ID {license?.currentDevice.fingerprintShort ?? "local"}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDeactivate()}
                className="mt-4 rounded-lg border border-white/[0.09] bg-white/[0.035] px-3 py-2 text-[10px] font-medium text-white/70 transition hover:border-rose-300/25 hover:bg-rose-300/[0.07] hover:text-rose-200 disabled:opacity-50"
              >
                Deactivate this device
              </button>
            </section>

            <section className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4">
              <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.15em] text-white/45">
                <KeyRound className="h-3.5 w-3.5" />
                License & devices
              </div>
              <div className="mt-3 font-mono text-[11px] text-white/80">
                {license?.licenseKeyMasked ?? "PEACH-****"}
              </div>
              {otherSlots.length > 0 ? (
                <div className="mt-3 space-y-2">
                  {otherSlots.map((slot) => (
                    <div key={slot.id} className="flex items-center justify-between gap-2 text-[10px]">
                      <span className="min-w-0 truncate text-white/55">
                        {slot.name} <span className="text-white/30">({slot.fingerprintShort})</span>
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDeactivate(slot.id)}
                        className="shrink-0 text-[#F5C1CB] transition hover:text-white hover:underline disabled:opacity-50"
                      >
                        Deactivate
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-2 text-[10px] leading-relaxed text-white/40">
                  {maxDevices <= 1
                    ? "Single-device license. Deactivate this device to transfer it."
                    : `${Math.max(0, maxDevices - activatedCount)} activation slot(s) remaining.`}
                </div>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRevalidate()}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-white/[0.09] bg-white/[0.035] px-3 py-2 text-[10px] font-medium text-white/70 transition hover:border-[#F5C1CB]/25 hover:bg-[#E88EAA]/[0.07] hover:text-[#F5C1CB] disabled:opacity-50"
              >
                <RefreshCw className="h-3 w-3" />
                Revalidate license
              </button>
            </section>
          </div>
        </div>
      )}

      {(feedback || license?.lastError) && (
        <div
          role="status"
          className={`mx-4 mb-4 flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-[11px] sm:mx-5 ${
            feedback?.ok
              ? "border-[#E88EAA]/30 bg-[#E88EAA]/[0.08] text-[#F5C1CB]"
              : "border-rose-400/25 bg-rose-400/[0.07] text-rose-200"
          }`}
        >
          {feedback?.ok ? (
            <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{feedback?.message ?? license?.lastError}</span>
        </div>
      )}
    </GlassSurface>
  );
}
