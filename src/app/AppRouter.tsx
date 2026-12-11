import { lazy, Suspense } from "react";
import { MainApp } from "@/app/MainApp";
import { CompanionView } from "@/features/widgets/CompanionView";
const AtmosAIFloatingView = lazy(async () => {
  const mod = await import("@/features/ai/AtmosAIFloatingView");
  return { default: mod.AtmosAIFloatingView };
});

const BenchmarkView = lazy(async () => {
  const mod = await import("@/features/scenes/gpu/BenchmarkView");
  return { default: mod.BenchmarkView };
});

const WallpaperView = lazy(async () => {
  const mod = await import("@/features/wallpaper/WallpaperView");
  return { default: mod.WallpaperView };
});

const LockScreenView = lazy(async () => {
  const mod = await import("@/features/lockscreen/LockScreenView");
  return { default: mod.LockScreenView };
});

export function AppRouter() {
  const params = new URLSearchParams(window.location.search);
  const windowKind = params.get("window");
  const isBenchmarkMode = params.get("benchmark") === "1";

  if (isBenchmarkMode) {
    return (
      <Suspense fallback={null}>
        <BenchmarkView />
      </Suspense>
    );
  }

  if (windowKind === "wallpaper") {
    return (
      <Suspense fallback={null}>
        <WallpaperView />
      </Suspense>
    );
  }

  if (windowKind === "lockscreen") {
    return (
      <Suspense fallback={null}>
        <LockScreenView />
      </Suspense>
    );
  }

  if (windowKind === "ai") {
    return (
      <Suspense fallback={null}>
        <AtmosAIFloatingView />
      </Suspense>
    );
  }

  return windowKind === "companion" ? <CompanionView /> : <MainApp />;
}
