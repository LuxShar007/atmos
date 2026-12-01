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
        "rounded-2xl transition-all duration-200",
        elevated
          ? "backdrop-blur-2xl backdrop-saturate-150 bg-[color-mix(in_srgb,var(--atmos-surface-elevated)_74%,transparent)] border border-[var(--atmos-border-strong)] shadow-[0_22px_54px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.16)]"
          : "atmos-glass",
        interactive &&
          "hover:border-[rgba(var(--atmos-accent-rgb),0.48)] hover:shadow-[0_24px_56px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.2)]",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}
