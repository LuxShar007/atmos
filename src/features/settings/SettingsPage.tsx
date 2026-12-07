import { useEffect, useState } from "react";
import { AtmosMark } from "@/components/AtmosMark";
import { GlassSurface } from "@/components/GlassSurface";
import { SectionHeader } from "@/components/SectionHeader";
import { SegmentedControl } from "@/components/SegmentedControl";
import { SliderControl } from "@/components/SliderControl";
import { ToggleSwitch } from "@/components/ToggleSwitch";
import { MediaSessionsPanel } from "@/features/media/MediaSessionsPanel";
import { LicenseSection } from "@/features/settings/LicenseSection";
import { useHardwareCapabilities } from "@/hooks/useHardwareCapabilities";
import { resolveQualitySettings, type HardwareCapabilities } from "@/lib/hardwareCapabilities";
import { getSystemMetrics, isDesktopRuntime } from "@/services/tauriBridge";
import { updaterService, useUpdaterState } from "@/services/updaterService";
import type {
  AppFontStyle,
  AppSettings,
  AppSnapshot,
  MediaCommandAction,
  QualityProfile,
  SystemMetrics,
} from "@/types/contracts";

interface SettingsPageProps {
  snapshot: AppSnapshot;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onSelectTheme: (themeId: string) => Promise<void>;
  onRefreshMedia: () => Promise<void>;
  onSelectSession: (sessionId: string) => Promise<void>;
  onControlMedia: (action: MediaCommandAction) => Promise<void>;
}

function formatRendererLabel(caps: HardwareCapabilities): string {
  if (!caps.webgl2Supported) {
    return "Canvas 2D";
  }
  const raw = caps.webglRenderer ?? "WebGL2";
  // Extract readable adapter name from ANGLE strings when present
  const angleMatch = /ANGLE\s*\([^,]+,\s*([^,(]+)/i.exec(raw);
  const adapter = (angleMatch?.[1] ?? raw).trim();
  const shortAdapter = adapter.length > 34 ? `${adapter.slice(0, 31)}...` : adapter;
  return caps.webgpu.available ? `WebGL2 · ${shortAdapter} (WebGPU Ready)` : `WebGL2 · ${shortAdapter}`;
}

export function SettingsPage({
  snapshot,
  onUpdateSettings,
  onSelectTheme,
  onRefreshMedia,
  onSelectSession,
  onControlMedia,
}: SettingsPageProps) {
  const { settings, runtime, themes } = snapshot;
  const capabilities = useHardwareCapabilities();
  const effectiveQuality = resolveQualitySettings(settings.qualityProfile, capabilities);
  const updater = useUpdaterState();
  const [metrics, setMetrics] = useState<SystemMetrics | null>(null);

  useEffect(() => {
    if (!isDesktopRuntime()) return;
    let active = true;
    const sample = () => {
      void getSystemMetrics().then((next) => {
        if (active && next) setMetrics(next);
      });
    };
    sample();
    const id = window.setInterval(sample, 5000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, []);

  return (
    <div className="space-y-6">
      <SectionHeader title="Settings" />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <GlassSurface className="lg:col-span-6 space-y-5 p-5">
          <div className="text-[13px] font-semibold text-[var(--atmos-text-primary)]">
            Performance & Window
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[13px] font-medium text-[var(--atmos-text-primary)]">
              Theme
            </span>
            <select
              aria-label="Application theme"
              value={settings.activeThemeId}
              onChange={(e) => void onSelectTheme(e.target.value)}
              className="cursor-pointer rounded-xl border border-[var(--atmos-border-subtle)] bg-black/35 px-3 py-1.5 text-[12px] font-medium text-[var(--atmos-text-primary)] outline-none focus:border-[var(--atmos-accent)]"
            >
              {themes.map((t) => (
                <option key={t.theme.id} value={t.theme.id} className="bg-[#121216] text-white">
                  {t.theme.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[13px] font-medium text-[var(--atmos-text-primary)]">
              Font
            </span>
            <select
              aria-label="Application font"
              value={settings.appFontFamily ?? "sf-pro"}
              onChange={(e) =>
                void onUpdateSettings({ appFontFamily: e.target.value as AppFontStyle })
              }
              className="cursor-pointer rounded-xl border border-[var(--atmos-border-subtle)] bg-black/35 px-3 py-1.5 text-[12px] font-medium text-[var(--atmos-text-primary)] outline-none focus:border-[var(--atmos-accent)]"
            >
              <option value="sf-pro" className="bg-[#121216] text-white">
                Apple Sans Pro
              </option>
              <option value="geometric" className="bg-[#121216] text-white">
                Geometric Modern
              </option>
              <option value="editorial-serif" className="bg-[#121216] text-white">
                Editorial Serif
              </option>
              <option value="modern-grotesk" className="bg-[#121216] text-white">
                Clean Grotesk
              </option>
              <option value="mono-tech" className="bg-[#121216] text-white">
                Technical Mono
              </option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[13px] font-medium text-[var(--atmos-text-primary)]">
              Quality
            </span>
            <SegmentedControl<QualityProfile>
              layoutId="quality-profile-pill"
              options={[
                { value: "auto", label: "Auto" },
                { value: "power-saver", label: "Eco" },
                { value: "balanced", label: "Balanced" },
                { value: "high-performance", label: "Ultra" },
              ]}
              value={settings.qualityProfile}
              reducedMotion={settings.reducedMotion}
              onChange={(qualityProfile) => void onUpdateSettings({ qualityProfile })}
            />
          </div>

          <ToggleSwitch
            label="Reduced Motion"
            checked={settings.reducedMotion}
            onChange={(reducedMotion) => void onUpdateSettings({ reducedMotion })}
          />

          <div className="space-y-2 rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.025] p-3">
            <ToggleSwitch
              label="Motion Blur · Wallpaper, Interface & Lyrics"
              checked={settings.motionBlurEnabled}
              onChange={(motionBlurEnabled) => void onUpdateSettings({ motionBlurEnabled })}
            />
            <SliderControl label="Motion Blur Strength" value={settings.motionBlurIntensity} min={0.1} max={1} step={0.05}
              valueLabel={`${Math.round(settings.motionBlurIntensity * 100)}%`}
              onChange={(motionBlurIntensity) => void onUpdateSettings({ motionBlurIntensity })} />
          </div>

          <div className="space-y-3 rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.025] p-3">
            <div className="text-[12px] font-semibold text-[var(--atmos-text-primary)]">Ambient Desktop Engine</div>
            <ToggleSwitch label="Depth Parallax" checked={settings.wallpaperDepthEnabled} onChange={(wallpaperDepthEnabled) => void onUpdateSettings({ wallpaperDepthEnabled })} />
            <SliderControl label="Parallax Intensity" value={settings.wallpaperParallaxIntensity} min={0} max={1} step={0.05}
              valueLabel={`${Math.round(settings.wallpaperParallaxIntensity * 100)}%`}
              onChange={(wallpaperParallaxIntensity) => void onUpdateSettings({ wallpaperParallaxIntensity })} />
            <ToggleSwitch label="Aura Ambient Lighting" checked={settings.wallpaperAuraEnabled} onChange={(wallpaperAuraEnabled) => void onUpdateSettings({ wallpaperAuraEnabled })} />
            <ToggleSwitch label="Cinematic Finish · Vignette & Light Sweep" checked={settings.wallpaperCinematicEnabled} onChange={(wallpaperCinematicEnabled) => void onUpdateSettings({ wallpaperCinematicEnabled })} />
            <ToggleSwitch label="Environmental Particles" checked={settings.wallpaperParticlesEnabled} onChange={(wallpaperParticlesEnabled) => void onUpdateSettings({ wallpaperParticlesEnabled })} />
            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--atmos-text-secondary)]">Particle environment</span>
              <select value={settings.wallpaperParticleStyle} onChange={(event) => void onUpdateSettings({ wallpaperParticleStyle: event.target.value })}
                className="w-full rounded-lg border border-[var(--atmos-border-subtle)] bg-black/40 px-2.5 py-1.5 text-[11px] text-white">
                <option value="dust">Floating dust</option><option value="snow">Snow</option><option value="rain">Rain</option><option value="fireflies">Fireflies</option><option value="stars">Stars</option>
              </select>
            </label>
            <ToggleSwitch label="Adaptive Day / Night" checked={settings.adaptiveDesktopEnabled} onChange={(adaptiveDesktopEnabled) => void onUpdateSettings({ adaptiveDesktopEnabled })} />
            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--atmos-text-secondary)]">Desktop experience</span>
              <select value={settings.desktopExperienceMode} onChange={(event) => void onUpdateSettings({ desktopExperienceMode: event.target.value })}
                className="w-full rounded-lg border border-[var(--atmos-border-subtle)] bg-black/40 px-2.5 py-1.5 text-[11px] text-white">
                <option value="auto">Auto · music + time of day</option><option value="listening">Listening</option><option value="focus">Focus</option><option value="cinema">Cinema</option><option value="night">Night</option>
              </select>
            </label>
            <p className="text-[10px] leading-relaxed text-[var(--atmos-text-secondary)]">Particles cap at 30 FPS and scale with quality profile. Depth, Aura and cinematic overlays pause with the wallpaper when it is suspended.</p>
          </div>

          <ToggleSwitch
            label="Auto Listening Mode on Playback"
            checked={settings.autoModeOnPlayback}
            onChange={(autoModeOnPlayback) => void onUpdateSettings({ autoModeOnPlayback })}
          />

          <ToggleSwitch
            label="Auto Beat-Orbit Edge Light on Playback"
            checked={settings.autoEdgeLightOnPlayback}
            onChange={(autoEdgeLightOnPlayback) =>
              void onUpdateSettings({ autoEdgeLightOnPlayback })
            }
          />

          <ToggleSwitch
            label="Online Lyrics Lookup (LRCLIB)"
            checked={settings.lyricsOnlineLookup}
            onChange={(lyricsOnlineLookup) => void onUpdateSettings({ lyricsOnlineLookup })}
          />

          <ToggleSwitch
            label="Close to System Tray"
            checked={settings.minimizeToTray}
            onChange={(minimizeToTray) => void onUpdateSettings({ minimizeToTray })}
          />

          <ToggleSwitch
            label="Launch on Windows Startup"
            checked={settings.launchOnStartup}
            onChange={(launchOnStartup) => void onUpdateSettings({ launchOnStartup })}
          />

          <ToggleSwitch
            label="Windows Volume HUD"
            checked={settings.volumeHudEnabled ?? true}
            onChange={(volumeHudEnabled) => void onUpdateSettings({ volumeHudEnabled })}
          />

          <SliderControl
            label="Companion Opacity"
            value={settings.companionTransparency}
            min={0.45}
            max={1}
            step={0.05}
            valueLabel={`${Math.round(settings.companionTransparency * 100)}%`}
            onChange={(companionTransparency) =>
              void onUpdateSettings({ companionTransparency })
            }
          />
        </GlassSurface>

        <GlassSurface className="lg:col-span-6 space-y-3 p-5">
          <div className="mb-1 flex items-center gap-2 text-[13px] font-semibold text-[var(--atmos-text-primary)]">
            <AtmosMark className="h-4 w-4 shrink-0" />
            <span>Atmos · System</span>
          </div>

          <SettingRow label="Publisher" value="A5mos Studio" />
          <SettingRow label="Version" value={runtime.appVersion} />
          <SettingRow label="Renderer" value={formatRendererLabel(capabilities)} />
          <SettingRow
            label="Frame Target"
            value={`${effectiveQuality.targetFps} FPS (${capabilities.displayRefreshHz} Hz)`}
          />
          {metrics && (
            <SettingRow
              label="Resource Telemetry"
              value={[
                `CPU ${Math.round(metrics.cpuUsagePercent)}%`,
                `RAM ${(metrics.usedMemoryBytes / 1024 ** 3).toFixed(1)}/${(metrics.totalMemoryBytes / 1024 ** 3).toFixed(1)} GB`,
                metrics.gpuMemoryUsedBytes != null && metrics.gpuMemoryBudgetBytes
                  ? `VRAM ${Math.round(metrics.gpuMemoryUsedBytes / 1024 ** 2)}/${Math.round(metrics.gpuMemoryBudgetBytes / 1024 ** 2)} MB`
                  : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            />
          )}
          <SettingRow label="Media Integration" value={runtime.mediaAdapterStatus} />
          <SettingRow label="Audio Engine" value={runtime.audioAdapterStatus} />
          <SettingRow label="Lyrics" value={runtime.lyricsStatus} />

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.02] px-3.5 py-2.5 text-[12px]">
            <div className="min-w-0 flex-1">
              <div className="text-[var(--atmos-text-secondary)]">Software Updates</div>
              <div className="mt-0.5 truncate font-medium text-[var(--atmos-text-primary)]">
                {updater.status === "checking"
                  ? "Checking for updates..."
                  : updater.status === "up-to-date"
                    ? `Up to date (v${updater.currentVersion})`
                    : updater.status === "available"
                      ? `Update v${updater.availableVersion} available`
                      : updater.status === "error" && updater.errorMessage
                        ? updater.errorMessage
                        : `Installed v${updater.currentVersion}`}
              </div>
            </div>
            <button
              type="button"
              disabled={updater.status === "checking" || updater.status === "downloading" || updater.status === "installing"}
              onClick={() => void updaterService.checkForUpdates(false)}
              className="shrink-0 rounded-xl border border-white/12 bg-white/6 px-3 py-1.5 text-[12px] font-medium text-[var(--atmos-text-primary)] transition hover:bg-white/12 disabled:opacity-50"
            >
              {updater.status === "checking" ? "Checking..." : "Check for Updates"}
            </button>
          </div>
        </GlassSurface>
      </div>

      <LicenseSection license={snapshot.license} appVersion={runtime.appVersion} />

      <MediaSessionsPanel
        media={snapshot.media}
        onRefresh={onRefreshMedia}
        onSelectSession={onSelectSession}
        onControl={onControlMedia}
      />
    </div>
  );
}

function SettingRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.02] px-3.5 py-2.5 text-[12px]">
      <span className="text-[var(--atmos-text-secondary)]">{label}</span>
      <span className="truncate text-right font-medium text-[var(--atmos-text-primary)]">
        {value}
      </span>
    </div>
  );
}
