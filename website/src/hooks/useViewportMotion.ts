import { useEffect, useState, type RefObject } from "react";

export type ViewportTier = "mobile" | "tablet" | "desktop";
export type DevicePerformanceTier = "high" | "balanced" | "lite";

let cachedPerfTier: DevicePerformanceTier | null = null;

export function detectDevicePerformanceTier(): DevicePerformanceTier {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return "balanced";
  }
  if (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return "lite";
  }
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  if (nav.connection?.saveData) {
    return "lite";
  }
  const cores = typeof nav.hardwareConcurrency === "number" ? nav.hardwareConcurrency : 4;
  const mem = typeof nav.deviceMemory === "number" ? nav.deviceMemory : 4;
  if (cores <= 2 || mem <= 2) {
    return "lite";
  }
  if (cachedPerfTier) {
    return cachedPerfTier;
  }

  try {
    const canvas = document.createElement("canvas");
    const gl =
      (canvas.getContext("webgl2") as WebGL2RenderingContext | null) ||
      (canvas.getContext("webgl") as WebGLRenderingContext | null);
    if (!gl) {
      cachedPerfTier = "lite";
      return "lite";
    }
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "") : "";
    if (/swiftshader|llvmpipe|software|microsoft basic render/i.test(renderer)) {
      cachedPerfTier = "lite";
      return "lite";
    }
  } catch {
    cachedPerfTier = "lite";
    return "lite";
  }

  if (cores <= 4 || mem <= 4 || window.innerWidth < 768) {
    cachedPerfTier = "balanced";
    return "balanced";
  }
  cachedPerfTier = "high";
  return "high";
}

export function useDevicePerformanceTier(): DevicePerformanceTier {
  const [tier, setTier] = useState<DevicePerformanceTier>("balanced");

  useEffect(() => {
    setTier(detectDevicePerformanceTier());
  }, []);

  return tier;
}

export function useReducedMotionPreference(): boolean {
  const [reduced, setReduced] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  return reduced;
}

export function useViewportTier(): ViewportTier {
  const [tier, setTier] = useState<ViewportTier>("desktop");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncTier = () => {
      if (window.innerWidth < 768) setTier("mobile");
      else if (window.innerWidth < 1120) setTier("tablet");
      else setTier("desktop");
    };
    syncTier();
    let raf = 0;
    const onResize = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(syncTier);
    };
    window.addEventListener("resize", onResize, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return tier;
}

export function useInViewport(
  ref: RefObject<HTMLElement | null>,
  rootMargin = "160px 0px",
): boolean {
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setInView(entry.isIntersecting);
        }
      },
      { rootMargin, threshold: 0.01 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, rootMargin]);

  return inView;
}
