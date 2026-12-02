import { PEACH_EXPLORE_URL } from "@/lib/entitlements";

interface PeachNoticeProps {
  feature?: string;
  onExplorePeach?: () => void;
}

export function PeachNotice({ feature, onExplorePeach }: PeachNoticeProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.025] px-3 py-2 text-[12px]">
      <span className="text-[var(--atmos-text-secondary)]">
        {feature ? `${feature} · ` : ""}Available in Atmos Peach.
      </span>
      {onExplorePeach ? (
        <button
          type="button"
          onClick={onExplorePeach}
          className="cursor-pointer font-medium text-[var(--atmos-accent)] hover:underline"
        >
          Explore Atmos Peach
        </button>
      ) : (
        <a
          href={PEACH_EXPLORE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-[var(--atmos-accent)] hover:underline"
        >
          Explore Atmos Peach
        </a>
      )}
    </div>
  );
}
