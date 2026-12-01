import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface SectionHeaderProps {
  title: string;
  action?: ReactNode;
  className?: string;
}

export function SectionHeader({ title, action, className }: SectionHeaderProps) {
  return (
    <div className={cn("flex items-center justify-between gap-4", className)}>
      <h2 className="min-w-0 text-[16px] font-semibold tracking-[-0.015em] text-[var(--atmos-text-primary)]">
        {title}
      </h2>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
