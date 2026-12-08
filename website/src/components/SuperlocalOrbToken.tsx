import { useState } from "react";
import { motion } from "motion/react";
import { AtmosMark } from "@/components/AtmosMark";

const TOKEN_MODES = [
  { id: "edge", label: "FLUID EDGE", sub: "BEAT ORBIT · RGB", color: "#A855F7" },
  { id: "clock", label: "RIPPLE DIAL", sub: "ANALOG · WATER", color: "#06B6D4" },
  { id: "alive", label: "ALIVE 4K", sub: "GPU PARALLAX", color: "#FF9F7A" },
  { id: "lyrics", label: "KINETIC", sub: "SYNCED LYRICS", color: "#36D1B7" },
] as const;

export function SuperlocalOrbToken() {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [spinCount, setSpinCount] = useState(0);
  const [modeIndex, setModeIndex] = useState(0);

  const activeMode = TOKEN_MODES[modeIndex % TOKEN_MODES.length]!;

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - r.left) / Math.max(1, r.width) - 0.5;
    const ny = (e.clientY - r.top) / Math.max(1, r.height) - 0.5;
    setTilt({ rx: -ny * 22, ry: nx * 22 });
  };

  return (
    <div className="relative flex flex-col items-center justify-center py-2">
      {/* Ambient aura behind token */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-52 w-52 rounded-full opacity-35 blur-3xl transition-colors duration-500"
        style={{ background: activeMode.color }}
      />
      <motion.button
        type="button"
        onPointerMove={handlePointerMove}
        onPointerLeave={() => setTilt({ rx: 0, ry: 0 })}
        onClick={() => {
          setSpinCount((c) => c + 1);
          setModeIndex((i) => (i + 1) % TOKEN_MODES.length);
        }}
        animate={{
          rotateX: tilt.rx,
          rotateY: tilt.ry + spinCount * 360,
        }}
        whileTap={{ scale: 0.94 }}
        transition={{ type: "spring", stiffness: 220, damping: 20 }}
        style={{ transformStyle: "preserve-3d", perspective: 900 }}
        aria-label="Interactive Atmos 3D Orb Token — click to cycle live modes"
        title="Move cursor to tilt · Click to spin & cycle Atmos mode"
        className="group relative flex h-44 w-44 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-gradient-to-br from-white/[0.12] via-[#0c0c14]/90 to-black/95 shadow-[0_24px_60px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.3)] backdrop-blur-2xl"
      >
        {/* Dot-matrix outer ring */}
        <svg
          viewBox="0 0 180 180"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          {Array.from({ length: 36 }, (_, idx) => {
            const a = (idx * 10 * Math.PI) / 180;
            const cx = 90 + Math.cos(a) * 78;
            const cy = 90 + Math.sin(a) * 78;
            const lit = idx % 3 === 0;
            return (
              <circle
                key={idx}
                cx={cx}
                cy={cy}
                r={lit ? 1.8 : 1.1}
                fill={lit ? activeMode.color : "rgba(255,255,255,0.28)"}
              />
            );
          })}
        </svg>

        {/* Inner glass core */}
        <div
          className="relative flex h-28 w-28 flex-col items-center justify-center rounded-full border border-white/15 bg-black/55 shadow-[inset_0_0_24px_rgba(255,255,255,0.08)]"
          style={{ transform: "translateZ(24px)" }}
        >
          <AtmosMark className="h-8 w-8 transition-transform duration-300 group-hover:scale-110" />
          <span className="mt-2 font-mono text-[10px] font-semibold tracking-[0.22em] text-white">
            {activeMode.label}
          </span>
          <span
            className="mt-0.5 font-mono text-[8px] tracking-[0.16em]"
            style={{ color: activeMode.color }}
          >
            {activeMode.sub}
          </span>
        </div>
      </motion.button>
      <span className="mt-3 font-mono text-[10px] uppercase tracking-[0.24em] text-white/45">
        Click Token to Spin · {activeMode.label}
      </span>
    </div>
  );
}
