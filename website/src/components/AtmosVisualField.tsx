import { ArrowUpRight } from "lucide-react";
import { motion } from "motion/react";

export interface AtmosVisualItem {
  id: string;
  title: string;
  src: string;
  caption?: string;
  alt?: string;
}

interface AtmosVisualFieldProps {
  items: readonly AtmosVisualItem[];
  mode?: "depth" | "fan";
  className?: string;
  label?: string;
  onSelect: (item: AtmosVisualItem) => void;
}

/**
 * Atmos's own interpretation of ReactDrops-style depth and fan galleries.
 * Uses the product's real screenshots, CSS 3D transforms and Motion entrance
 * fades without adding a WebGL dependency or copying a third-party component.
 */
export function AtmosVisualField({
  items,
  mode = "depth",
  className = "",
  label = "Explore Atmos product screens",
  onSelect,
}: AtmosVisualFieldProps) {
  const visibleItems = items.slice(0, 5);

  return (
    <div
      className={`atmos-visual-field atmos-visual-field--${mode} ${className}`.trim()}
      role="group"
      aria-label={label}
    >
      <div className="atmos-visual-field-rings" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>

      {visibleItems.map((item, index) => (
        <motion.button
          key={item.id}
          type="button"
          className={`atmos-field-card atmos-field-card-${index + 1}`}
          onClick={() => onSelect(item)}
          aria-label={`Open ${item.title} in the visual archive`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.65, delay: index * 0.08, ease: [0.22, 1, 0.36, 1] }}
        >
          <span className="atmos-field-card-glass">
            <img src={item.src} alt={item.alt ?? item.title} loading="lazy" />
            <span className="atmos-field-card-reflection" aria-hidden="true" />
          </span>
          <span className="atmos-field-card-caption">
            <span>{String(index + 1).padStart(2, "0")} / ATMOS</span>
            <strong>{item.title}</strong>
          </span>
          <span className="atmos-field-card-open" aria-hidden="true">
            <ArrowUpRight size={15} />
          </span>
        </motion.button>
      ))}
    </div>
  );
}
