import { lazy, Suspense } from "react";
import { MainApp } from "@/app/MainApp";
import { CompanionView } from "@/features/widgets/CompanionView";

const BenchmarkView = lazy(async () => {
  const mod = await import("@/features/scenes/gpu/BenchmarkView");
  return { default: mod.BenchmarkView };
});

const WallpaperView = lazy(async () => {
  const mod = await import("@/features/wallpaper/WallpaperView");
  return { default: mod.WallpaperView };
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


  return windowKind === "companion" ? <CompanionView /> : <MainApp />;
}
