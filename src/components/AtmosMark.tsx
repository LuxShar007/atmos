import type { SVGProps } from "react";

export type AtmosMarkVariant = "violet" | "white" | "black" | "current";

export interface AtmosMarkProps extends Omit<SVGProps<SVGSVGElement>, "viewBox"> {
  variant?: AtmosMarkVariant;
}

const STROKE_BY_VARIANT: Record<AtmosMarkVariant, string> = {
  violet: "#8C60D1",
  white: "#FFFFFF",
  black: "#09090B",
  current: "currentColor",
};

const RIBBON_PATH =
  "M87.811 291.653L41.811 205.653C30.811 185.653 35.811 170.653 53.811 156.653L198.811 43.6533C215.811 30.6533 229.811 34.6533 242.811 52.6533L319.811 160.653C332.811 179.653 326.811 194.653 305.811 202.653C260.811 219.653 216.811 228.653 174.811 247.653";

/**
 * Official Atmos primary brand mark exported from Figma node 8:7 (`atmos-ribbon`).
 * Preserves the exact canonical vector path, viewBox (363x328), and stroke geometry.
 */
export function AtmosMark({
  variant = "violet",
  className,
  "aria-hidden": ariaHidden = true,
  ...props
}: AtmosMarkProps) {
  return (
    <svg
      viewBox="-8 -12 390 352"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden={ariaHidden}
      className={className}
      {...props}
    >
      {variant === "violet" && (
        <path
          d={RIBBON_PATH}
          transform="translate(14, -4)"
          stroke="#FFFFFF"
          strokeWidth={72}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      <path
        d={RIBBON_PATH}
        stroke={STROKE_BY_VARIANT[variant]}
        strokeWidth={72}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
