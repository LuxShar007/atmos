import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, LayoutPanelTop } from "lucide-react";
import { SegmentedControl } from "@/components/SegmentedControl";
import { SliderControl } from "@/components/SliderControl";
import { ToggleSwitch } from "@/components/ToggleSwitch";
import {
  COMPANION_SECTIONS,
  moveCompanionSection,
  readCompanionLayoutSettings,
  subscribeCompanionLayoutSettings,
  writeCompanionLayoutSettings,
  type CompanionDensity,
  type CompanionLayoutSettings,
  type CompanionSectionId,
} from "@/lib/companionLayout";

export function CompanionLayoutSettings() {
  const [layout, setLayout] = useState<CompanionLayoutSettings>(() => readCompanionLayoutSettings());

  useEffect(
    () => subscribeCompanionLayoutSettings(setLayout),
    [],
  );

  const update = (patch: Partial<CompanionLayoutSettings>) => {
    const next: CompanionLayoutSettings = {
      ...layout,
      ...patch,
      visibleSections: {
        ...layout.visibleSections,
        ...(patch.visibleSections ?? {}),
      },
      sectionOrder: patch.sectionOrder ?? layout.sectionOrder,
    };
    setLayout(next);
    writeCompanionLayoutSettings(next);
  };

  const move = (id: CompanionSectionId, direction: -1 | 1) => {
    update({ sectionOrder: moveCompanionSection(layout.sectionOrder, id, direction) });
  };

  return (
    <div className="space-y-3 rounded-xl border border-[var(--atmos-border-subtle)] bg-white/[0.025] p-3">
      <div className="flex items-center gap-2">
        <LayoutPanelTop className="h-3.5 w-3.5 text-[var(--atmos-highlight)]" />
        <span className="text-[12px] font-semibold text-[var(--atmos-text-primary)]">
          Companion layout
        </span>
      </div>
      <p className="text-[10px] leading-relaxed text-[var(--atmos-text-secondary)]">
        Shape the Orb panel, hide controls you do not use, and change the order of its sections.
        Changes sync to the floating Orb.
      </p>

      <SegmentedControl<CompanionDensity>
        layoutId="companion-density"
        options={[
          { value: "compact", label: "Compact" },
          { value: "comfortable", label: "Comfortable" },
        ]}
        value={layout.density}
        onChange={(density) => update({ density })}
      />

      <SliderControl
        label="Panel width"
        value={layout.panelWidth}
        min={320}
        max={520}
        step={10}
        valueLabel={`${layout.panelWidth}px`}
        onChange={(panelWidth) => update({ panelWidth })}
      />

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {COMPANION_SECTIONS.map((section) => (
          <ToggleSwitch
            key={section.id}
            label={section.label}
            checked={layout.visibleSections[section.id]}
            onChange={(visible) =>
              update({ visibleSections: { [section.id]: visible } as CompanionLayoutSettings["visibleSections"] })
            }
          />
        ))}
      </div>

      <div className="space-y-1.5 border-t border-white/[0.07] pt-2.5">
        <div className="text-[10px] font-semibold uppercase tracking-[0.13em] text-[var(--atmos-text-secondary)]">
          Section order
        </div>
        {layout.sectionOrder.map((id, index) => {
          const section = COMPANION_SECTIONS.find((entry) => entry.id === id);
          if (!section) return null;
          return (
            <div
              key={id}
              className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-black/[0.12] px-2.5 py-1.5"
            >
              <span className="text-[10px] font-medium text-white/75">
                {index + 1}. {section.label}
              </span>
              <span className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label={`Move ${section.label} up`}
                  disabled={index === 0}
                  onClick={() => move(id, -1)}
                  className="rounded-md border border-white/10 p-1 text-white/70 hover:bg-white/10 disabled:opacity-25"
                >
                  <ChevronUp className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  aria-label={`Move ${section.label} down`}
                  disabled={index === layout.sectionOrder.length - 1}
                  onClick={() => move(id, 1)}
                  className="rounded-md border border-white/10 p-1 text-white/70 hover:bg-white/10 disabled:opacity-25"
                >
                  <ChevronDown className="h-3 w-3" />
                </button>
              </span>
            </div>
          );
        })}
      </div>
      <button
        type="button"
        onClick={() => {
          writeCompanionLayoutSettings({
            panelWidth: 386,
            density: "comfortable",
            visibleSections: {
              player: true,
              scenes: true,
              cover: true,
              lyrics: true,
              actions: true,
            },
            sectionOrder: ["player", "scenes", "cover", "lyrics", "actions"],
          });
        }}
        className="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[10px] font-medium text-white/65 hover:bg-white/[0.08] hover:text-white"
      >
        Restore Companion defaults
      </button>
    </div>
  );
}
