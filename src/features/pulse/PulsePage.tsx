import { useEffect, useRef, useState } from "react";
import { LockKeyhole, RefreshCw, Volume2 } from "lucide-react";
import { GlassSurface } from "@/components/GlassSurface";
import { SectionHeader } from "@/components/SectionHeader";
import { SliderControl } from "@/components/SliderControl";
import { ToggleSwitch } from "@/components/ToggleSwitch";
import { useHardwareCapabilities, useWindowSuspended } from "@/hooks/useHardwareCapabilities";
import { getLatestAudioFeatures, subscribeAudioFeatures } from "@/lib/audioFeatureBus";
import { resolveQualitySettings } from "@/lib/hardwareCapabilities";
import { hasEntitlement } from "@/lib/entitlements";
import type { AppSnapshot, AudioFeatures, PulseConfig } from "@/types/contracts";

interface PulsePageProps {
  snapshot: AppSnapshot;
  onTogglePulse: (enabled: boolean) => Promise<void>;
  onUpdatePulse: (patch: Partial<PulseConfig>) => Promise<void>;
  onRefreshDevices: () => Promise<void>;
  onRequestPeachUpgrade: () => void;
}

export function PulsePage({
  snapshot,
  onTogglePulse,
  onUpdatePulse,
  onRefreshDevices,
  onRequestPeachUpgrade,
}: PulsePageProps) {
  const { pulse, settings } = snapshot;
  const active = pulse.status === "active";
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const capabilities = useHardwareCapabilities();
  const suspended = useWindowSuspended();
  const quality = resolveQualitySettings(settings.qualityProfile, capabilities);
  const hasAdvancedVisualizer = hasEntitlement(snapshot, "peach.advanced_visualizer");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let disposed = false;
    let phase = 0;
    let lastTickMs = 0;
    let lastDrawMs = 0;
    let latestFeatures: AudioFeatures | null = getLatestAudioFeatures();
    const peakCaps = new Float32Array(32);
    const frameIntervalMs = 1000 / quality.targetFps;

    const resize = () => {
      const parent = canvas.parentElement;
      const width = parent?.clientWidth || 640;
      const height = parent?.clientHeight || 280;
      const dpr = Math.min(window.devicePixelRatio || 1, quality.dprCap);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      if (typeof ctx.setTransform === "function") {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };

    const drawStaticOrFrame = (dtSec: number) => {
      const width = canvas.clientWidth || 640;
      const height = canvas.clientHeight || 280;
      const features = latestFeatures;
      const isLive = active && features !== null;

      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = "rgba(9, 9, 13, 0.72)";
      ctx.fillRect(0, 0, width, height);

      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, height / 2);
      ctx.lineTo(width, height / 2);
      ctx.stroke();

      if (!isLive || !features) {
        return;
      }

      const intensity = pulse.config.animationIntensity * quality.intensityScale;
      const glow = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        8,
        width * 0.5,
        height * 0.5,
        width * 0.48,
      );
      glow.addColorStop(
        0,
        `rgba(232, 142, 170, ${Math.min(0.45, 0.08 + features.bass * 0.38)})`,
      );
      glow.addColorStop(1, "rgba(9, 9, 13, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      // Subtle translucent harmonic spectrum bars with smooth peak caps
      const samples = features.waveform;
      const barCount = 32;
      const barStep = width / barCount;
      const barWidth = Math.max(3, barStep * 0.52);
      for (let b = 0; b < barCount; b += 1) {
        const idx = Math.floor((b / barCount) * samples.length);
        const amp = Math.min(1, Math.abs(samples[idx] ?? 0) * 1.35 * intensity);
        const prevCap = peakCaps[b] ?? 0;
        const nextCap = amp > prevCap ? amp : Math.max(0, prevCap - dtSec * 0.75);
        peakCaps[b] = nextCap;

        const barH = Math.max(3, amp * height * 0.34);
        const x = b * barStep + (barStep - barWidth) * 0.5;
        ctx.fillStyle = `rgba(232, 142, 170, ${0.14 + amp * 0.28})`;
        ctx.fillRect(x, height - barH - 12, barWidth, barH);

        const capY = height - Math.max(4, nextCap * height * 0.34) - 15;
        ctx.fillStyle = "rgba(245, 193, 203, 0.66)";
        ctx.fillRect(x, capY, barWidth, 2);
      }

      // Continuous center-mirrored ribbon wave
      if (samples.length > 1) {
        const stepX = width / (samples.length - 1);
        ctx.beginPath();
        samples.forEach((sample, idx) => {
          const x = idx * stepX;
          const y = height * 0.46 + sample * height * 0.36 * intensity;
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.strokeStyle = "#F5C1CB";
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.beginPath();
        samples.forEach((sample, idx) => {
          const x = idx * stepX;
          const y = height * 0.46 - sample * height * 0.22 * intensity;
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.strokeStyle = "rgba(232, 142, 170, 0.45)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      phase += settings.reducedMotion ? 0 : dtSec * (1.2 + features.rms * 4.5);
      const particleCount = Math.max(8, Math.min(24, Math.floor(quality.particleCount * 0.18)));
      for (let i = 0; i < particleCount; i += 1) {
        const ratio = i / particleCount;
        const x = width * (0.08 + ratio * 0.84);
        const waveOffset = Math.sin(phase + i * 0.65) * (16 + features.high * 44) * intensity;
        const y = height * 0.46 + waveOffset;
        const radius = 1.8 + features.mid * 4.5 * intensity;
        ctx.fillStyle = `rgba(245, 193, 203, ${0.24 + features.rms * 0.56})`;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lastTickMs = 0;
      lastDrawMs = 0;
    };

    const draw = (nowMs: number) => {
      rafId = 0;
      if (disposed || suspended || !active) return;

      if (lastDrawMs > 0 && nowMs - lastDrawMs < frameIntervalMs - 1.2) {
        rafId = requestAnimationFrame(draw);
        return;
      }

      const dtSec = lastTickMs === 0 ? 1 / 60 : Math.min(0.05, (nowMs - lastTickMs) / 1000);
      lastTickMs = nowMs;
      lastDrawMs = nowMs;

      drawStaticOrFrame(dtSec);

      if (!settings.reducedMotion && active && !suspended) {
        rafId = requestAnimationFrame(draw);
      }
    };

    resize();
    drawStaticOrFrame(0);

    const observer =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    if (observer && canvas.parentElement) {
      observer.observe(canvas.parentElement);
    }

    const unsubAudio = subscribeAudioFeatures((features) => {
      latestFeatures = features;
      if (settings.reducedMotion && active && !suspended) {
        drawStaticOrFrame(0);
      }
    });

    if (active && !suspended && !settings.reducedMotion) {
      rafId = requestAnimationFrame(draw);
    }

    return () => {
      disposed = true;
      stopLoop();
      unsubAudio();
      observer?.disconnect();
    };
  }, [
    active,
    pulse.config.animationIntensity,
    quality.dprCap,
    quality.intensityScale,
    quality.particleCount,
    quality.targetFps,
    settings.reducedMotion,
    suspended,
  ]);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Pulse"
        action={
          <ToggleSwitch
            label="Audio Capture"
            checked={pulse.config.enabled}
            disabled={!snapshot.runtime.isTauri}
            onChange={(enabled) => void onTogglePulse(enabled)}
          />
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <GlassSurface className="lg:col-span-8 overflow-hidden p-0">
          <div className="flex items-center justify-between border-b border-[var(--atmos-border-subtle)] px-5 py-3">
            <span className="text-[12px] font-medium text-[var(--atmos-text-primary)]">
              Waveform
            </span>
            <span className="text-[11px] text-[var(--atmos-text-secondary)]">
              {pulse.activeDeviceName ?? (pulse.status === "disabled" ? "Off" : pulse.status)}
            </span>
          </div>

          <div className="relative h-72 w-full">
            <canvas ref={canvasRef} className="block h-full w-full" />
            {!active && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 text-center">
                <Volume2 className="h-5 w-5 text-[var(--atmos-text-muted)]" />
                <span className="text-[12px] text-[var(--atmos-text-secondary)]">
                  {pulse.message ?? (snapshot.runtime.isTauri ? "Audio capture off" : "Unavailable")}
                </span>
              </div>
            )}
          </div>
        </GlassSurface>

        <GlassSurface className="lg:col-span-4 space-y-5 p-5">
          <div className="text-[13px] font-semibold text-[var(--atmos-text-primary)]">
            Spectrum
          </div>

          <PulseSpectrumMeters active={active} suspended={suspended} />

          <div className="space-y-4 border-t border-[var(--atmos-border-subtle)] pt-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-medium text-[var(--atmos-text-primary)]">
                  Output Device
                </span>
                <button
                  type="button"
                  aria-label="Refresh audio devices"
                  onClick={() => void onRefreshDevices()}
                  disabled={!snapshot.runtime.isTauri}
                  className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-[var(--atmos-highlight)] hover:underline disabled:opacity-40"
                >
                  <RefreshCw className="h-3 w-3" />
                  Refresh
                </button>
              </div>
              <select
                value={pulse.config.selectedDeviceId ?? ""}
                disabled={!snapshot.runtime.isTauri || !hasAdvancedVisualizer}
                onChange={(e) =>
                  void onUpdatePulse({
                    selectedDeviceId: e.target.value || null,
                  })
                }
                className="w-full rounded-xl border border-[var(--atmos-border-subtle)] bg-black/45 px-3 py-2 text-[12px] text-[var(--atmos-text-primary)] outline-none focus:border-[var(--atmos-accent)] disabled:opacity-50"
              >
                <option value="">System Default</option>
                {pulse.devices.map((dev) => (
                  <option key={dev.id} value={dev.id}>
                    {dev.name}
                  </option>
                ))}
              </select>
            </div>

            <SliderControl
              label="Sensitivity"
              value={pulse.config.sensitivity}
              min={0.3}
              max={2.5}
              step={0.05}
              valueLabel={`${pulse.config.sensitivity.toFixed(2)}x`}
              onChange={(sensitivity) => void onUpdatePulse({ sensitivity })}
            />

            <SliderControl
              label="Animation Intensity"
              value={pulse.config.animationIntensity}
              min={0.2}
              max={1.5}
              step={0.05}
              valueLabel={`${Math.round(pulse.config.animationIntensity * 100)}%`}
              onChange={(animationIntensity) => void onUpdatePulse({ animationIntensity })}
            />

            <SliderControl
              label="Bass Gain"
              value={pulse.config.bassGain ?? 1.0}
              min={0}
              max={2.0}
              step={0.05}
              valueLabel={`${(pulse.config.bassGain ?? 1.0).toFixed(2)}x`}
              onChange={(bassGain) => void onUpdatePulse({ bassGain })}
              disabled={!hasAdvancedVisualizer}
            />

            <SliderControl
              label="Mid Gain"
              value={pulse.config.midGain ?? 1.0}
              min={0}
              max={2.0}
              step={0.05}
              valueLabel={`${(pulse.config.midGain ?? 1.0).toFixed(2)}x`}
              onChange={(midGain) => void onUpdatePulse({ midGain })}
              disabled={!hasAdvancedVisualizer}
            />

            <SliderControl
              label="High Gain"
              value={pulse.config.highGain ?? 1.0}
              min={0}
              max={2.0}
              step={0.05}
              valueLabel={`${(pulse.config.highGain ?? 1.0).toFixed(2)}x`}
              onChange={(highGain) => void onUpdatePulse({ highGain })}
              disabled={!hasAdvancedVisualizer}
            />

            {!hasAdvancedVisualizer && (
              <div className="rounded-2xl border border-[#F5C1CB]/20 bg-[#E88EAA]/[0.07] p-3.5">
                <div className="flex items-center gap-2 text-[12px] font-semibold text-white">
                  <LockKeyhole className="h-3.5 w-3.5 text-[#F5C1CB]" />
                  Advanced audio controls are part of Atmos Peach
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-white/55">
                  Unlock output-device selection and per-band Bass, Mid, and High EQ.
                </p>
                <button
                  type="button"
                  onClick={onRequestPeachUpgrade}
                  className="mt-3 inline-flex cursor-pointer items-center rounded-lg bg-[#8065FF] px-3 py-2 text-[11px] font-semibold text-white transition hover:bg-[#927CFF]"
                >
                  Unlock advanced EQ with Peach
                </button>
              </div>
            )}
          </div>
        </GlassSurface>
      </div>
    </div>
  );
}

function PulseSpectrumMeters({ active, suspended }: { active: boolean; suspended: boolean }) {
  const [levels, setLevels] = useState<{ bass: number; mid: number; high: number; rms: number }>({
    bass: 0,
    mid: 0,
    high: 0,
    rms: 0,
  });

  useEffect(() => {
    if (!active || suspended) {
      return;
    }
    let lastUpdateMs = 0;
    return subscribeAudioFeatures((features) => {
      const now = performance.now();
      if (now - lastUpdateMs < 75) return;
      lastUpdateMs = now;
      if (!features) {
        setLevels({ bass: 0, mid: 0, high: 0, rms: 0 });
        return;
      }
      setLevels({
        bass: features.bass,
        mid: features.mid,
        high: features.high,
        rms: features.rms,
      });
    });
  }, [active, suspended]);

  const effective = active ? levels : { bass: 0, mid: 0, high: 0, rms: 0 };

  return (
    <div className="space-y-3">
      <BandMeter label="Bass" value={effective.bass} />
      <BandMeter label="Mid" value={effective.mid} />
      <BandMeter label="High" value={effective.high} />
      <BandMeter label="Level" value={effective.rms} />
    </div>
  );
}

function BandMeter({ label, value }: { label: string; value: number }) {
  const pct = Math.max(0, Math.min(100, Math.round(value * 100)));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-[var(--atmos-text-secondary)]">{label}</span>
        <span className="font-mono tabular-nums text-[var(--atmos-text-primary)]">{pct}%</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
        <div
          style={{ width: `${pct}%` }}
          className="h-full rounded-full bg-gradient-to-r from-[var(--atmos-accent)] to-[var(--atmos-highlight)] transition-[width] duration-75"
        />
      </div>
    </div>
  );
}
