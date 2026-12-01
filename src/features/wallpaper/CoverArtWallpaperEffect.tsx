import type { WallpaperCoverStyle } from "@/types/contracts";

interface CoverArtWallpaperEffectProps {
  artworkDataUrl: string | null;
  styleMode: WallpaperCoverStyle;
}

export function CoverArtWallpaperEffect({
  artworkDataUrl,
  styleMode,
}: CoverArtWallpaperEffectProps) {
  if (styleMode === "none" || !artworkDataUrl) {
    return null;
  }

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* SVG Artistic Displacement Filters for Oil Paint & Crumpled Paper */}
      <svg className="absolute h-0 w-0" aria-hidden="true">
        <defs>
          <filter id="atmos-oil-paint" x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.018 0.024"
              numOctaves="4"
              seed="7"
              result="noise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale="26"
              xChannelSelector="R"
              yChannelSelector="G"
              result="displaced"
            />
            <feGaussianBlur in="displaced" stdDeviation="1.2" result="soft" />
            <feColorMatrix
              in="soft"
              type="saturate"
              values="1.38"
            />
          </filter>

          <filter id="atmos-crumpled-paper" x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence
              type="turbulence"
              baseFrequency="0.028 0.028"
              numOctaves="3"
              seed="14"
              result="crumple"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="crumple"
              scale="18"
              xChannelSelector="R"
              yChannelSelector="B"
            />
          </filter>
        </defs>
      </svg>

      {styleMode === "oil-paint" && (
        <>
          <img
            src={artworkDataUrl}
            alt=""
            style={{ filter: "url(#atmos-oil-paint)" }}
            className="h-full w-full scale-105 object-cover opacity-55 transition-opacity duration-700"
          />
          {/* Subtle Canvas Weave & Vignette */}
          <div
            className="absolute inset-0 opacity-25 mix-blend-overlay"
            style={{
              backgroundImage:
                "repeating-linear-gradient(0deg, rgba(255,255,255,0.08) 0 1px, transparent 1px 4px), repeating-linear-gradient(90deg, rgba(0,0,0,0.12) 0 1px, transparent 1px 4px)",
            }}
          />
          <div className="absolute inset-0 bg-radial from-transparent via-black/25 to-black/70" />
        </>
      )}

      {styleMode === "crumpled-paper" && (
        <>
          <img
            src={artworkDataUrl}
            alt=""
            style={{ filter: "url(#atmos-crumpled-paper) contrast(1.08) saturate(0.92)" }}
            className="h-full w-full scale-105 object-cover opacity-50 transition-opacity duration-700"
          />
          {/* Crumpled Paper Fold Creases */}
          <div
            className="absolute inset-0 opacity-45 mix-blend-soft-light"
            style={{
              backgroundImage:
                "linear-gradient(128deg, rgba(255,255,255,0.28) 0%, transparent 18%, rgba(0,0,0,0.45) 32%, transparent 46%, rgba(255,255,255,0.22) 64%, rgba(0,0,0,0.38) 82%, transparent 100%), linear-gradient(38deg, rgba(0,0,0,0.35) 0%, transparent 25%, rgba(255,255,255,0.24) 48%, transparent 72%, rgba(0,0,0,0.32) 100%)",
            }}
          />
          <div className="absolute inset-0 bg-radial from-transparent via-black/30 to-black/75" />
        </>
      )}
    </div>
  );
}
