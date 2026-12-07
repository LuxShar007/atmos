import { useState } from "react";
import { PeachUpgradeModal } from "@/components/PeachUpgradeModal";

interface PeachNoticeProps {
  feature?: string;
  onExplorePeach?: () => void;
}

export function PeachNotice({ feature, onExplorePeach }: PeachNoticeProps) {
  const [upgradeOpen, setUpgradeOpen] = useState(false);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.025] px-3 py-2 text-[12px]">
        <span className="text-[var(--atmos-text-secondary)]">
          {feature ? `${feature} · ` : ""}Available in Atmos Peach.
        </span>
        <button
          type="button"
          onClick={() => {
            if (onExplorePeach) {
              onExplorePeach();
            } else {
              setUpgradeOpen(true);
            }
          }}
          className="cursor-pointer font-medium text-[var(--atmos-accent)] hover:underline"
        >
          Explore Atmos Peach
        </button>
      </div>
      <PeachUpgradeModal
        open={upgradeOpen}
        feature={feature}
        onClose={() => setUpgradeOpen(false)}
      />
    </>
  );
}
