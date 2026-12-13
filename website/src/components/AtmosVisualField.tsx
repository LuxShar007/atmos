import { ArrowUpRight } from "lucide-react";
import { useEffect, useRef, type CSSProperties } from "react";
import { motion, useReducedMotion } from "motion/react";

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
  count?: number;
  speed?: number;
  rotationSpeed?: number;
}

interface DepthPlaneStyle extends CSSProperties {
  "--depth-x": string;
  "--depth-y": string;
  "--depth-delay": string;
  "--depth-order": number;
  "--depth-cycle": string;
  "--depth-rotation": string;
  "--depth-entry-delay": string;
}

function DepthField({
  items,
  count = 36,
  speed = 1,
  rotationSpeed = 11,
  label,
  onSelect,
}: Pick<AtmosVisualFieldProps, "items" | "count" | "speed" | "rotationSpeed" | "label" | "onSelect">) {
  const fieldRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const planeCount = Math.min(48, Math.max(items.length, count));
  const travelDuration = Math.max(12, 30 / Math.max(0.5, speed));
  const orbitDuration = Math.max(24, 3960 / Math.max(1, rotationSpeed));

  useEffect(() => {
    const field = fieldRef.current;
    if (!field || reduceMotion) return;

    let resetHandle: number | undefined;
    const impulse = () => {
      field.dataset.scrollImpulse = "true";
      if (resetHandle !== undefined) window.clearTimeout(resetHandle);
      resetHandle = window.setTimeout(() => {
        delete field.dataset.scrollImpulse;
      }, 460);
    };

    window.addEventListener("scroll", impulse, { passive: true });
    field.addEventListener("wheel", impulse, { passive: true });
    return () => {
      window.removeEventListener("scroll", impulse);
      field.removeEventListener("wheel", impulse);
      if (resetHandle !== undefined) window.clearTimeout(resetHandle);
    };
  }, [reduceMotion]);

  if (items.length === 0) return null;

  return (
    <div
      ref={fieldRef}
      className={`atmos-depth-cloud${reduceMotion ? " is-reduced-motion" : ""}`}
      role="group"
      aria-label={label}
      data-testid="atmos-depth-cloud"
      data-layer-count={planeCount}
      style={{
        "--depth-cycle": `${travelDuration}s`,
        "--depth-rotation": `${orbitDuration}s`,
      } as CSSProperties}
    >
      <div className="atmos-depth-vignette" aria-hidden="true" />
      <div className="atmos-depth-orbit" aria-hidden="true">
        {Array.from({ length: planeCount }, (_, index) => {
          // Golden-angle placement avoids a spiral while keeping the cloud naturally distributed.
          const angle = index * 137.508;
          const radians = (angle * Math.PI) / 180;
          const ring = 0.5 + ((index * 7) % 5) * 0.14;
          const x = Math.cos(radians) * 340 * ring;
          const y = Math.sin(radians) * 205 * ring;
          // Spatial arrival order is deliberately independent from image assignment.
          const sourceIndex = (index * 5 + Math.floor(index / items.length)) % items.length;
          const item = items[sourceIndex]!;
          const isInteractive = index < items.length;
          const commonStyle: DepthPlaneStyle = {
            "--depth-x": `${x.toFixed(1)}px`,
            "--depth-y": `${y.toFixed(1)}px`,
            "--depth-delay": reduceMotion ? "0s" : `-${(index / planeCount) * travelDuration}s`,
            "--depth-order": index + 1,
            "--depth-cycle": `${travelDuration}s`,
            "--depth-rotation": `${orbitDuration}s`,
            "--depth-entry-delay": reduceMotion ? "0s" : `${Math.min(index * 0.035, 0.7)}s`,
          };

          return (
            <div className="atmos-depth-plane" style={commonStyle} key={`depth-${index}`}>
              <div className="atmos-depth-counter">
                {isInteractive ? (
                  <button
                    type="button"
                    className="atmos-depth-card"
                    onClick={() => onSelect(item)}
                    aria-label={`Explore ${item.title} in the Atmos gallery`}
                    tabIndex={0}
                  >
                    <img src={item.src} alt={item.alt ?? item.title} loading="lazy" draggable={false} />
                    <span className="atmos-depth-card-caption">{item.title}</span>
                    <span className="atmos-depth-card-open" aria-hidden="true"><ArrowUpRight size={14} /></span>
                  </button>
                ) : (
                  <div className="atmos-depth-card atmos-depth-card--ambient" aria-hidden="true">
                    <img src={item.src} alt="" loading="lazy" draggable={false} />
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="atmos-depth-center-glow" aria-hidden="true" />
    </div>
  );
}

/**
 * Atmos's own implementation of the depth-field interaction.
 * The depth mode uses CSS 3D image planes with a perspective travel loop;
 * the fan mode remains the original, interactive screenshot gallery.
 */
export function AtmosVisualField({
  items,
  mode = "depth",
  className = "",
  label = "Explore Atmos product screens",
  onSelect,
  count = 36,
  speed = 1,
  rotationSpeed = 11,
}: AtmosVisualFieldProps) {
  const visibleItems = items.slice(0, 8);

  if (mode === "depth") {
    return (
      <div className={`atmos-visual-field atmos-visual-field--depth ${className}`.trim()}>
        <DepthField
          items={visibleItems}
          count={count}
          speed={speed}
          rotationSpeed={rotationSpeed}
          label={label}
          onSelect={onSelect}
        />
      </div>
    );
  }

  const fanItems = visibleItems.slice(0, 5);

  return (
    <div
      className={`atmos-visual-field atmos-visual-field--fan ${className}`.trim()}
      role="group"
      aria-label={label}
    >
      <div className="atmos-visual-field-rings" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>

      {fanItems.map((item, index) => (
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
