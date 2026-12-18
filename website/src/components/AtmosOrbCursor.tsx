import { useEffect, useRef } from "react";

interface AtmosOrbCursorProps {
  theme?: "dark" | "light";
  disabled?: boolean;
}

export function AtmosOrbCursor({
  theme = "dark",
  disabled = false,
}: AtmosOrbCursorProps) {
  const orbRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (disabled || typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    if (reduced || coarse) return;

    const orb = orbRef.current;
    const ring = ringRef.current;
    if (!orb || !ring) return;

    let targetX = -100;
    let targetY = -100;
    let orbX = -100;
    let orbY = -100;
    let ringX = -100;
    let ringY = -100;
    let visible = false;
    let interactive = false;
    let pressed = false;
    let rafId = 0;
    let lastTs = performance.now();

    const setCursorActive = (active: boolean) => {
      document.documentElement.classList.toggle("atmos-orb-cursor-active", active);
    };

    const applyStyles = () => {
      const orbScale = pressed ? 0.82 : interactive ? 1.35 : 1;
      const ringScale = pressed ? 0.9 : interactive ? 1.45 : 1;
      const op = visible ? "1" : "0";
      orb.style.opacity = op;
      ring.style.opacity = visible ? (interactive ? "0.95" : "0.68") : "0";
      orb.style.transform = `translate3d(${orbX}px, ${orbY}px, 0) translate(-50%, -50%) scale(${orbScale})`;
      ring.style.transform = `translate3d(${ringX}px, ${ringY}px, 0) translate(-50%, -50%) scale(${ringScale})`;
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      // Time-normalized exponential smoothing for consistent 60Hz/144Hz/240Hz feel
      const orbAlpha = 1 - Math.exp(-38 * dt);
      const ringAlpha = 1 - Math.exp(-18 * dt);

      orbX += (targetX - orbX) * orbAlpha;
      orbY += (targetY - orbY) * orbAlpha;
      ringX += (targetX - ringX) * ringAlpha;
      ringY += (targetY - ringY) * ringAlpha;

      applyStyles();

      const settled =
        !visible ||
        (Math.abs(targetX - orbX) < 0.08 &&
          Math.abs(targetY - orbY) < 0.08 &&
          Math.abs(targetX - ringX) < 0.08 &&
          Math.abs(targetY - ringY) < 0.08);

      if (settled) {
        orbX = targetX;
        orbY = targetY;
        ringX = targetX;
        ringY = targetY;
        applyStyles();
        rafId = 0;
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const ensureLoop = () => {
      if (rafId === 0) {
        lastTs = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const hideCursor = () => {
      visible = false;
      pressed = false;
      interactive = false;
      setCursorActive(false);
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      applyStyles();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") {
        hideCursor();
        return;
      }
      const el = e.target as HTMLElement | null;
      if (el instanceof HTMLIFrameElement) {
        hideCursor();
        return;
      }
      targetX = e.clientX;
      targetY = e.clientY;
      if (!visible) {
        orbX = targetX;
        orbY = targetY;
        ringX = targetX;
        ringY = targetY;
        visible = true;
        setCursorActive(true);
      }
      interactive = Boolean(
        el?.closest("a, button, input, select, textarea, [role='button'], summary"),
      );
      ensureLoop();
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      pressed = true;
      ensureLoop();
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      pressed = false;
      ensureLoop();
    };

    const onVisibilityChange = () => {
      if (document.hidden) hideCursor();
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("pointercancel", hideCursor, { passive: true });
    window.addEventListener("blur", hideCursor, { passive: true });
    document.addEventListener("mouseleave", hideCursor, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      setCursorActive(false);
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", hideCursor);
      window.removeEventListener("blur", hideCursor);
      document.removeEventListener("mouseleave", hideCursor);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [disabled]);

  const isLight = theme === "light";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[120] overflow-hidden"
    >
      <div
        ref={ringRef}
        style={{ opacity: 0, willChange: "transform, opacity" }}
        className={`absolute top-0 left-0 h-8 w-8 rounded-full border transition-[border-color] duration-150 ${
          isLight
            ? "border-[#6848F5]/55 bg-[#8065FF]/10 shadow-[0_0_18px_rgba(104,72,245,0.22)]"
            : "border-[#D5CAFF]/55 bg-[#8065FF]/12 shadow-[0_0_22px_rgba(128,101,255,0.35)]"
        }`}
      />
      <div
        ref={orbRef}
        style={{ opacity: 0, willChange: "transform, opacity" }}
        className={`absolute top-0 left-0 h-3.5 w-3.5 rounded-full ${
          isLight
            ? "bg-radial from-[#ffffff] via-[#8065FF] to-[#5235d4] shadow-[0_0_14px_rgba(104,72,245,0.55)]"
            : "bg-radial from-[#ffffff] via-[#D5CAFF] to-[#8065FF] shadow-[0_0_16px_rgba(213,202,255,0.75)]"
        }`}
      />
    </div>
  );
}
