import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

interface GlassSurfaceProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  elevated?: boolean;
  interactive?: boolean;
}

export function GlassSurface({
  children,
  className,
  elevated = false,
  interactive = false,
  ...rest
}: GlassSurfaceProps) {
  return (
    <div
      className={cn(
        "rounded-2xl transition-[border-color,background-color] duration-150",
        elevated
          ? "backdrop-blur-md backdrop-saturate-125 bg-[color-mix(in_srgb,var(--atmos-surface-elevated)_84%,transparent)] border border-[var(--atmos-border-strong)] shadow-[0_18px_42px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.14)]"
          : "atmos-glass",
        interactive &&
          "hover:border-[rgba(var(--atmos-accent-rgb),0.48)]",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}
