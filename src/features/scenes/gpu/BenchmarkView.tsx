import { useEffect, useState } from "react";
import { publishAudioFeatures } from "@/lib/audioFeatureBus";
import {
  detectHardwareCapabilities,
  type HardwareCapabilities,
} from "@/lib/hardwareCapabilities";
import { runSceneBenchmark, type SceneBenchmarkReport } from "./benchmark";
import { SceneEngineController } from "./SceneEngineController";

interface BenchmarkSuiteSummary {
  completed: boolean;
  capabilities: HardwareCapabilities;
  reports: SceneBenchmarkReport[];
  staticIdleCheck: {
    stillEnteredStaticPause: boolean;
    reducedMotionEnteredStaticPause: boolean;
  };
  glErrorsDetected: number;
}

declare global {
  interface Window {
    __ATMOS_BENCHMARK__?: BenchmarkSuiteSummary;
  }
}

export function BenchmarkView() {
  const [summary, setSummary] = useState<BenchmarkSuiteSummary | null>(null);

  useEffect(() => {
    let cancelled = false;
    let audioTimer = 0;

    async function runAll() {
      const capabilities = await detectHardwareCapabilities();
      if (cancelled) return;

      // Drive realistic 40 Hz audio packets during the Pulse benchmark without touching React state
      let tick = 0;
      audioTimer = window.setInterval(() => {
        tick += 1;
        const phase = tick * 0.24;
        const bass = 0.35 + 0.35 * Math.abs(Math.sin(phase));
        const mid = 0.25 + 0.3 * Math.abs(Math.cos(phase * 0.7));
        const high = 0.2 + 0.25 * Math.abs(Math.sin(phase * 1.4));
        const waveform = new Array<number>(64).fill(0).map((_, idx) => {
          return Math.sin(phase + idx * 0.32) * (0.25 + bass * 0.45);
        });
        publishAudioFeatures({
          bass,
          mid,
          high,
          rms: (bass + mid + high) / 3,
          peak: Math.max(bass, mid, high),
          waveform,
          timestampMs: performance.now(),
        });
      }, 25);

      const reports: SceneBenchmarkReport[] = [];
      reports.push(
        await runSceneBenchmark({
          sceneId: "drift",
          qualityProfile: "power-saver",
          capabilities,
          width: 1280,
          height: 720,
          durationMs: 1200,
        }),
      );
      reports.push(
        await runSceneBenchmark({
          sceneId: "drift",
          qualityProfile: "balanced",
          capabilities,
          width: 1280,
          height: 720,
          durationMs: 1200,
        }),
      );
      reports.push(
        await runSceneBenchmark({
          sceneId: "drift",
          qualityProfile: "high-performance",
          capabilities,
          width: 1280,
          height: 720,
          durationMs: 1200,
        }),
      );
      reports.push(
        await runSceneBenchmark({
          sceneId: "aurora",
          qualityProfile: "balanced",
          capabilities,
          width: 1920,
          height: 1080,
          durationMs: 1200,
        }),
      );
      reports.push(
        await runSceneBenchmark({
          sceneId: "aurora",
          qualityProfile: "high-performance",
          capabilities,
          width: 1920,
          height: 1080,
          durationMs: 1200,
        }),
      );
      reports.push(
        await runSceneBenchmark({
          sceneId: "focus",
          qualityProfile: "balanced",
          capabilities,
          width: 1280,
          height: 720,
          durationMs: 1200,
        }),
      );
      reports.push(
        await runSceneBenchmark({
          sceneId: "pulse",
          qualityProfile: "balanced",
          capabilities,
          width: 1280,
          height: 720,
          durationMs: 1200,
          pulseActive: true,
        }),
      );
      reports.push(
        await runSceneBenchmark({
          sceneId: "pulse",
          qualityProfile: "high-performance",
          capabilities,
          width: 1920,
          height: 1080,
          durationMs: 1200,
          pulseActive: true,
        }),
      );

      clearInterval(audioTimer);
      publishAudioFeatures(null);

      // Verify Still & ReducedMotion idle pause + WebGL getError() status
      const testCanvas = document.createElement("canvas");
      const stillCtrl = new SceneEngineController(testCanvas, {
        sceneId: "still",
        intensity: 0.8,
        reducedMotion: false,
        qualityProfile: "balanced",
        capabilities,
        accentHex: "#E88EAA",
        highlightHex: "#F5C1CB",
        paletteOverride: null,
        pulseActive: false,
        suspended: false,
      });
      const stillEnteredStaticPause = stillCtrl.getDiagnostics().staticIdlePaused;
      const gl = testCanvas.getContext("webgl2");
      const glErrorsDetected = gl && gl.getError() !== gl.NO_ERROR ? 1 : 0;
      stillCtrl.dispose({ releaseContext: true });

      const rmCanvas = document.createElement("canvas");
      const rmCtrl = new SceneEngineController(rmCanvas, {
        sceneId: "drift",
        intensity: 0.8,
        reducedMotion: true,
        qualityProfile: "balanced",
        capabilities,
        accentHex: "#E88EAA",
        highlightHex: "#F5C1CB",
        paletteOverride: null,
        pulseActive: false,
        suspended: false,
      });
      const reducedMotionEnteredStaticPause = rmCtrl.getDiagnostics().staticIdlePaused;
      rmCtrl.dispose({ releaseContext: true });

      if (cancelled) return;
      const result: BenchmarkSuiteSummary = {
        completed: true,
        capabilities,
        reports,
        staticIdleCheck: {
          stillEnteredStaticPause,
          reducedMotionEnteredStaticPause,
        },
        glErrorsDetected,
      };
      window.__ATMOS_BENCHMARK__ = result;
      setSummary(result);
    }

    void runAll();

    return () => {
      cancelled = true;
      clearInterval(audioTimer);
      publishAudioFeatures(null);
    };
  }, []);

  return (
    <pre
      id="benchmark-output"
      className="min-h-screen bg-[#09090B] p-6 font-mono text-xs text-zinc-200"
    >
      {summary ? JSON.stringify(summary, null, 2) : "Running Atmos GPU benchmark..."}
    </pre>
  );
}
