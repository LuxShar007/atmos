import { ArrowUpRight } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { motion, useInView, useReducedMotion } from "motion/react";

export interface AtmosVisualItem {
  id: string;
  title: string;
  src: string;
  caption?: string;
  alt?: string;
}

type FanEntrance = "stack" | "deal" | "rise" | "flip" | "circular" | "deck";

interface AtmosVisualFieldProps {
  items: readonly AtmosVisualItem[];
  mode?: "depth" | "fan";
  className?: string;
  label?: string;
  onSelect: (item: AtmosVisualItem) => void;
  count?: number;
  speed?: number;
  rotationSpeed?: number;
  entrance?: FanEntrance;
  stackFrom?: "left" | "right";
  stagger?: number;
  bounce?: number;
  spacing?: number;
  curve?: number;
  tilt?: number;
  lift?: number;
  spread?: number;
  cardWidth?: number;
  aspectRatio?: number;
  radius?: number;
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
  speed = 5,
  rotationSpeed = 11,
  label,
  onSelect,
}: Pick<AtmosVisualFieldProps, "items" | "count" | "speed" | "rotationSpeed" | "label" | "onSelect">) {
  const fieldRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const planeCount = Math.min(48, Math.max(items.length, count));
  const travelDuration = Math.max(12, 96 / Math.max(0.5, speed));
  const orbitDuration = Math.max(24, 360 / Math.max(1, rotationSpeed));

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
      <div className="atmos-depth-orbit">
        {Array.from({ length: planeCount }, (_, index) => {
          const angle = index * 137.508;
          const radians = (angle * Math.PI) / 180;
          const ring = 0.5 + ((index * 7) % 5) * 0.14;
          const x = Math.cos(radians) * 340 * ring;
          const y = Math.sin(radians) * 205 * ring;
          const sourceIndex = (index + Math.floor(index / items.length) * 3) % items.length;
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

function getFanEntrancePose(entrance: FanEntrance, index: number, center: number, stackFrom: "left" | "right") {
  const direction = (index - center) * (stackFrom === "left" ? 1 : -1);
  const side = direction < 0 ? -1 : 1;

  switch (entrance) {
    case "deal":
      return { x: side * 380, y: 130, rotateZ: side * 24, rotateY: side * 22, scale: 0.82 };
    case "rise":
      return { x: 0, y: 330, rotateZ: 0, rotateY: 0, scale: 0.9 };
    case "flip":
      return { x: 0, y: 0, rotateZ: direction * 5, rotateY: -88, scale: 0.94 };
    case "circular":
      return { x: side * 320, y: -210, rotateZ: side * -48, rotateY: side * 24, scale: 0.82 };
    case "deck":
      return { x: side * 350, y: 34, rotateZ: side * 18, rotateY: 86, scale: 0.82 };
    case "stack":
    default:
      return { x: 0, y: 0, rotateZ: direction * -19, rotateY: -12, scale: 0.78 };
  }
}

/** An Atmos interpretation of the spring-driven, focus-aware Fan Gallery. */
function FanGallery({
  items,
  label,
  onSelect,
  count = 5,
  entrance = "stack",
  stackFrom = "left",
  speed = 0.7,
  stagger = 0.085,
  bounce = 0.35,
  spacing = 0.58,
  curve = 0.15,
  tilt = 14.5,
  lift = 42,
  spread = 0.2,
  cardWidth = 148,
  aspectRatio = 1.6,
  radius = 16,
}: Pick<AtmosVisualFieldProps, "items" | "label" | "onSelect" | "count" | "entrance" | "stackFrom" | "speed" | "stagger" | "bounce" | "spacing" | "curve" | "tilt" | "lift" | "spread" | "cardWidth" | "aspectRatio" | "radius">) {
  const fieldRef = useRef<HTMLDivElement>(null);
  const hasEntered = useInView(fieldRef, { once: true, amount: 0.22 });
  const reduceMotion = useReducedMotion();
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const [fieldWidth, setFieldWidth] = useState(720);
  const fanItems = items.slice(0, Math.max(1, Math.min(15, count)));
  const center = (fanItems.length - 1) / 2;

  useEffect(() => {
    const node = fieldRef.current;
    if (!node) return;
    const measure = () => setFieldWidth(node.getBoundingClientRect().width || 720);
    measure();
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(measure);
      observer.observe(node);
      return () => observer.disconnect();
    }
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const requestedSpan = cardWidth + Math.max(0, fanItems.length - 1) * cardWidth * spacing;
  const fitScale = Math.min(1, Math.max(0.56, (fieldWidth - 16) / requestedSpan));
  const fittedCardWidth = cardWidth * fitScale;
  const imageHeight = fittedCardWidth / aspectRatio;
  const safeSpeed = Math.max(0.3, speed);
  const stiffness = 190 / safeSpeed;
  const damping = Math.max(12, 23 - bounce * 9);

  return (
    <div
      ref={fieldRef}
      className="atmos-fan-gallery"
      role="group"
      aria-label={label}
      data-testid="atmos-fan-gallery"
      data-entrance={entrance}
      data-count={fanItems.length}
    >
      <div className="atmos-fan-ambient" aria-hidden="true" />
      {fanItems.map((item, index) => {
        const normalized = fanItems.length === 1 ? 0 : (index - center) / Math.max(0.5, center);
        const baseX = normalized * fittedCardWidth * spacing;
        const baseY = Math.abs(normalized) ** 2 * imageHeight * curve;
        const baseRotate = normalized * tilt;
        const isFocused = focusedIndex === index;
        const gapDirection = focusedIndex === null || index === focusedIndex ? 0 : index < focusedIndex ? -1 : 1;
        const distance = focusedIndex === null ? 0 : Math.abs(index - focusedIndex);
        const focusGap = gapDirection * fittedCardWidth * (spread + Math.max(0, distance - 1) * 0.025);
        const target = {
          x: baseX + focusGap,
          y: baseY - (isFocused ? lift : 0),
          rotateZ: isFocused ? 0 : baseRotate,
          rotateY: 0,
          scale: isFocused ? 1.075 : 1,
        };
        const initial = getFanEntrancePose(entrance, index, center, stackFrom);
        const zIndex = isFocused ? 80 : stackFrom === "left" ? index + 1 : fanItems.length - index;
        const cardStyle: CSSProperties = {
          width: fittedCardWidth,
          marginLeft: -fittedCardWidth / 2,
          marginTop: -(imageHeight + 42) / 2,
          borderRadius: radius,
          zIndex,
        };

        return (
          <motion.button
            key={item.id}
            type="button"
            className={`atmos-fan-card${isFocused ? " is-focused" : ""}`}
            style={cardStyle}
            initial={reduceMotion ? target : initial}
            animate={reduceMotion || hasEntered ? target : initial}
            transition={{
              type: "spring",
              stiffness,
              damping,
              mass: 0.92,
              delay: reduceMotion ? 0 : hasEntered ? index * stagger : 0,
            }}
            onHoverStart={() => setFocusedIndex(index)}
            onHoverEnd={() => setFocusedIndex(null)}
            onFocus={() => setFocusedIndex(index)}
            onBlur={() => setFocusedIndex(null)}
            onClick={() => onSelect(item)}
            aria-label={`Open ${item.title} in the visual archive`}
            whileTap={reduceMotion ? undefined : { scale: 0.98 }}
          >
            <span className="atmos-fan-card-media" style={{ aspectRatio, borderRadius: Math.max(4, radius - 5) }}>
              <img src={item.src} alt={item.alt ?? item.title} loading="lazy" draggable={false} />
              <span className="atmos-fan-card-refraction" aria-hidden="true" />
              <span className="atmos-fan-card-open" aria-hidden="true"><ArrowUpRight size={15} /></span>
            </span>
            <span className="atmos-fan-card-caption">
              <span>{String(index + 1).padStart(2, "0")} / ATMOS</span>
              <strong>{item.title}</strong>
            </span>
          </motion.button>
        );
      })}
      <div className="atmos-fan-floor-glow" aria-hidden="true" />
    </div>
  );
}

/**
 * Atmos's own implementation of the Depth Field and Fan Gallery interactions.
 * The depth mode uses CSS 3D image planes; fan mode uses spring-driven cards.
 */
export function AtmosVisualField({
  items,
  mode = "depth",
  className = "",
  label = "Explore Atmos product screens",
  onSelect,
  count = 36,
  speed,
  rotationSpeed = 11,
  entrance = "stack",
  stackFrom = "left",
  stagger,
  bounce,
  spacing,
  curve,
  tilt,
  lift,
  spread,
  cardWidth,
  aspectRatio,
  radius,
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

  return (
    <div className={`atmos-visual-field atmos-visual-field--fan ${className}`.trim()}>
      <FanGallery
        items={visibleItems}
        label={label}
        onSelect={onSelect}
        count={count === 36 ? 5 : count}
        speed={speed ?? 0.7}
        entrance={entrance}
        stackFrom={stackFrom}
        stagger={stagger ?? 0.085}
        bounce={bounce ?? 0.35}
        spacing={spacing ?? 0.58}
        curve={curve ?? 0.15}
        tilt={tilt ?? 14.5}
        lift={lift ?? 42}
        spread={spread ?? 0.2}
        cardWidth={cardWidth ?? 148}
        aspectRatio={aspectRatio ?? 1.6}
        radius={radius ?? 16}
      />
    </div>
  );
}
