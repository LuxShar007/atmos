import type { ReactElement } from "react";

interface MotionBlurFiltersProps {
  intensity: number;
}

function makeKernel(intensity: number, scale = 1): string {
  const amount = Math.max(0, Math.min(1, intensity)) * scale;
  const sideWeights = [0.035, 0.07, 0.13, 0.13, 0.07, 0.035];
  const centerWeight = 1 - sideWeights.reduce((sum, weight) => sum + weight, 0) * amount;
  const values = [
    sideWeights[0]! * amount,
    sideWeights[1]! * amount,
    sideWeights[2]! * amount,
    centerWeight,
    sideWeights[3]! * amount,
    sideWeights[4]! * amount,
    sideWeights[5]! * amount,
  ];
  return values.map((value) => value.toFixed(5)).join(" ");
}

export function MotionBlurFilters({ intensity }: MotionBlurFiltersProps): ReactElement {
  const uiKernel = makeKernel(intensity);
  const lyricKernel = makeKernel(intensity, 0.42);

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="0"
      height="0"
      className="pointer-events-none absolute"
      style={{ position: "absolute", width: 0, height: 0, overflow: "hidden" }}
    >
      <defs>
        <filter id="atmos-motion-blur-x" x="-24%" y="-24%" width="148%" height="148%" colorInterpolationFilters="sRGB">
          <feConvolveMatrix order="7 1" kernelMatrix={uiKernel} divisor="1" edgeMode="duplicate" preserveAlpha="true" />
        </filter>
        <filter id="atmos-motion-blur-y" x="-24%" y="-24%" width="148%" height="148%" colorInterpolationFilters="sRGB">
          <feConvolveMatrix order="1 7" kernelMatrix={uiKernel} divisor="1" edgeMode="duplicate" preserveAlpha="true" />
        </filter>
        <filter id="atmos-motion-blur-lyric-x" x="-24%" y="-24%" width="148%" height="148%" colorInterpolationFilters="sRGB">
          <feConvolveMatrix order="7 1" kernelMatrix={lyricKernel} divisor="1" edgeMode="duplicate" preserveAlpha="true" />
        </filter>
      </defs>
    </svg>
  );
}
