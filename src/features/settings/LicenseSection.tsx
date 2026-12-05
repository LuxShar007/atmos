import { useState } from "react";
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
  onLicenseUpdated?: (next: LicenseState) => void;
}

export function LicenseSection({ license: initialLicense, onLicenseUpdated }: LicenseSectionProps) {
  const [localLicenseState, setLocalLicenseState] = useState<{
    source: LicenseState | undefined;
    value: LicenseState | undefined;
  }>({ source: initialLicense, value: initialLicense });
  // Accept new app snapshots without erasing an immediate local command result.
  // The object identity changes when the app reports a newer backend snapshot.
  const license = localLicenseState.source === initialLicense
    ? localLicenseState.value
    : initialLicense;
  const isPeach =
    license?.edition === "peach" &&
    (license.status === "activated" || license.status === "offline-grace");

  const [licenseKey, setLicenseKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const applyLicense = (next: LicenseState) => {
    setLocalLicenseState({ source: initialLicense, value: next });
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

  const otherSlots = (license?.devices ?? []).filter((d) => !d.isCurrent);

  return (
    <GlassSurface className="space-y-4 p-5">
      <div className="text-[13px] font-semibold text-[var(--atmos-text-primary)]">License</div>

      {!isPeach ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.02] p-3.5">
              <div className="text-[13px] font-semibold text-[var(--atmos-text-primary)]">
                Atmos Free
              </div>
              <div className="mt-0.5 text-[12px] text-[var(--atmos-text-secondary)]">
                Free forever.
              </div>
              <ul className="mt-2 space-y-1 text-[11px] text-[var(--atmos-text-secondary)]">
                <li>• Drift, Still &amp; Focus ambient scenes</li>
                <li>• Core desktop widgets &amp; focus timer</li>
                <li>• Synced lyrics stage, fonts &amp; placement</li>
              </ul>
            </div>

            <div className="flex flex-col justify-between gap-3 rounded-xl border border-[rgba(var(--atmos-accent-rgb),0.28)] bg-[rgba(var(--atmos-accent-rgb),0.06)] p-3.5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-[var(--atmos-text-primary)]">
                    Atmos Peach
                  </span>
                  <span className="rounded-full border border-amber-300/40 bg-amber-400/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                    v1.0.0
                  </span>
                </div>
                <div className="mt-0.5 text-[12px] text-[var(--atmos-text-secondary)]">
                  Lifetime license · 1, 3, or 5 Windows devices.
                </div>
                <ul className="mt-2 space-y-1 text-[11px] text-[var(--atmos-text-secondary)]">
                  <li>• Aurora &amp; Pulse GPU reactive scenes</li>
                  <li>• Animated perimeter ray</li>
                  <li>• Multi-monitor, EQ bands, Pro widgets &amp; Theme Studio</li>
                </ul>
              </div>
              <div>
                <a
                  href={PEACH_EXPLORE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block rounded-xl bg-[var(--atmos-accent)] px-3.5 py-1.5 text-[12px] font-medium text-white transition hover:brightness-110"
                >
                  Explore Atmos Peach
                </a>
              </div>
            </div>
          </div>

          <form onSubmit={(e) => void handleActivate(e)} className="flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              aria-label="Atmos Peach license key"
              placeholder="Enter Atmos Peach license key"
              value={licenseKey}
              onChange={(e) => setLicenseKey(e.target.value)}
              disabled={busy}
              className="min-w-[240px] flex-1 rounded-xl border border-[var(--atmos-border-subtle)] bg-black/35 px-3.5 py-2 text-[12px] text-[var(--atmos-text-primary)] outline-none placeholder:text-[var(--atmos-text-secondary)] focus:border-[var(--atmos-accent)]"
            />
            <button
              type="submit"
              disabled={busy}
              className="cursor-pointer rounded-xl border border-white/15 bg-white/8 px-4 py-2 text-[12px] font-medium text-[var(--atmos-text-primary)] transition hover:bg-white/14 disabled:opacity-50"
            >
              {busy ? "Activating..." : "Activate"}
            </button>
          </form>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[rgba(var(--atmos-accent-rgb),0.3)] bg-[rgba(var(--atmos-accent-rgb),0.07)] p-3.5">
            <div>
              <div className="text-[13px] font-semibold text-[var(--atmos-text-primary)]">
                Atmos Peach — Activated
              </div>
              <div className="mt-0.5 text-[12px] text-[var(--atmos-text-secondary)]">
                {license?.status === "offline-grace" && license.offlineGraceRemainingDays != null
                  ? `Tier: ${formatTierLabel(license?.tier, license?.maxDevices)} · Offline grace (${license.offlineGraceRemainingDays} days remaining)`
                  : `Tier: ${formatTierLabel(license?.tier, license?.maxDevices)}`}
              </div>
            </div>
            <div className="text-[12px] font-medium text-[var(--atmos-text-primary)]">
              {license?.activatedDevicesCount ?? 1} of {license?.maxDevices ?? 1} devices
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.02] p-3.5 text-[12px]">
              <div className="text-[var(--atmos-text-secondary)]">Current Device</div>
              <div className="mt-1 font-medium text-[var(--atmos-text-primary)]">
                {license?.currentDevice.name ?? "Windows PC"}
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-[var(--atmos-text-secondary)]">
                ID {license?.currentDevice.fingerprintShort ?? "local"}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDeactivate()}
                className="mt-3 cursor-pointer rounded-lg border border-white/12 bg-white/5 px-3 py-1 text-[11px] font-medium text-[var(--atmos-text-primary)] hover:bg-white/10 disabled:opacity-50"
              >
                Deactivate this device
              </button>
            </div>

            <div className="rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.02] p-3.5 text-[12px]">
              <div className="text-[var(--atmos-text-secondary)]">License Key & Other Slot</div>
              <div className="mt-1 font-mono text-[12px] text-[var(--atmos-text-primary)]">
                {license?.licenseKeyMasked ?? "PEACH-****"}
              </div>
              {otherSlots.length > 0 ? (
                <div className="mt-2 space-y-1.5">
                  {otherSlots.map((slot) => (
                    <div key={slot.id} className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="truncate text-[var(--atmos-text-secondary)]">
                        {slot.name} ({slot.fingerprintShort})
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDeactivate(slot.id)}
                        className="cursor-pointer text-[var(--atmos-accent)] hover:underline"
                      >
                        Deactivate
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-1.5 text-[11px] text-[var(--atmos-text-secondary)]">
                  {(license?.maxDevices ?? 1) <= 1
                    ? "Single-device license. Deactivate this device to transfer to another PC."
                    : `${Math.max(0, (license?.maxDevices ?? 1) - (license?.activatedDevicesCount ?? 1))} activation slot(s) remaining.`}
                </div>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRevalidate()}
                className="mt-3 cursor-pointer rounded-lg border border-white/12 bg-white/5 px-3 py-1 text-[11px] font-medium text-[var(--atmos-text-primary)] hover:bg-white/10 disabled:opacity-50"
              >
                Revalidate
              </button>
            </div>
          </div>
        </div>
      )}

      {(feedback || license?.lastError) && (
        <div
          role="status"
          className={`rounded-xl border px-3.5 py-2 text-[12px] ${
            feedback?.ok
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
              : "border-rose-500/30 bg-rose-500/10 text-rose-200"
          }`}
        >
          {feedback?.message ?? license?.lastError}
        </div>
      )}
    </GlassSurface>
  );
}
