import { useEffect, useRef } from "react";
import { SceneEngineController } from "@/features/scenes/gpu/SceneEngineController";
import { useHardwareCapabilities, useWindowSuspended } from "@/hooks/useHardwareCapabilities";
import { cn } from "@/lib/utils";
import type { QualityProfile, SceneId } from "@/types/contracts";

interface SceneCanvasProps {
  sceneId: SceneId;
  intensity: number;
  speed?: number;
  qualityProfile?: QualityProfile;
  reducedMotion: boolean;
  accentHex?: string;
  highlightHex?: string;
  paletteOverride?: string[] | null;
  pulseActive?: boolean;
  suspended?: boolean;
  globalPointerInteractive?: boolean;
  className?: string;
}

export function SceneCanvas({
  sceneId,
  intensity,
  speed = 1.0,
  qualityProfile = "auto",
  reducedMotion,
  accentHex = "#7C5CFF",
  highlightHex = "#B8A9FF",
  paletteOverride = null,
  pulseActive = false,
  suspended: explicitSuspended = false,
  globalPointerInteractive = false,
  className,
}: SceneCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<SceneEngineController | null>(null);
  const capabilities = useHardwareCapabilities();
  const windowSuspended = useWindowSuspended();
  const suspended = explicitSuspended || windowSuspended;

  const latestConfigRef = useRef({
    sceneId,
    intensity,
    speed,
    reducedMotion,
    qualityProfile,
    capabilities,
    accentHex,
    highlightHex,
    paletteOverride,
    pulseActive,
    suspended,
  });

  // Update mutable snapshot inside effect (react-hooks/refs compliant)
  useEffect(() => {
    latestConfigRef.current = {
      sceneId,
      intensity,
      speed,
      reducedMotion,
      qualityProfile,
      capabilities,
      accentHex,
      highlightHex,
      paletteOverride,
      pulseActive,
      suspended,
    };
    controllerRef.current?.updateConfig(latestConfigRef.current);
  }, [
    sceneId,
    intensity,
    speed,
    reducedMotion,
    qualityProfile,
    capabilities,
    accentHex,
    highlightHex,
    paletteOverride,
    pulseActive,
    suspended,
  ]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const controller = new SceneEngineController(canvas, latestConfigRef.current);
    controllerRef.current = controller;

    const updateSize = () => {
      const parent = canvas.parentElement;
      const width = parent?.clientWidth || canvas.clientWidth || 640;
      const height = parent?.clientHeight || canvas.clientHeight || 360;
      controller.setViewportSize(width, height);
    };

    updateSize();
    const observer =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(updateSize) : null;
    if (observer && canvas.parentElement) {
      observer.observe(canvas.parentElement);
    }

    const handlePointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      controller.setPointerOffset(nx, -ny);
    };

    const handlePointerDown = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const uvX = (e.clientX - rect.left) / rect.width;
      const uvY = 1 - (e.clientY - rect.top) / rect.height;
      controller.triggerRipple(uvX, uvY);
    };

    const handlePointerLeave = () => {
      controller.setPointerOffset(0, 0);
    };

    const target: EventTarget = globalPointerInteractive ? window : canvas;
    target.addEventListener("pointermove", handlePointerMove as EventListener, { passive: true });
    target.addEventListener("pointerdown", handlePointerDown as EventListener, { passive: true });
    canvas.addEventListener("pointerleave", handlePointerLeave, { passive: true });

    return () => {
      target.removeEventListener("pointermove", handlePointerMove as EventListener);
      target.removeEventListener("pointerdown", handlePointerDown as EventListener);
      canvas.removeEventListener("pointerleave", handlePointerLeave);
      observer?.disconnect();
      controller.dispose();
      controllerRef.current = null;
    };
  }, [globalPointerInteractive]);

  return <canvas ref={canvasRef} className={cn("block h-full w-full", className)} />;
}
