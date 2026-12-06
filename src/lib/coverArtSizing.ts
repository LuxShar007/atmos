export interface RenderSurfaceSize {
  width: number;
  height: number;
}

function positiveFinite(value: number, fallback: number): number {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

/**
 * Returns the texture-space scale used by object-fit: cover.
 * It preserves aspect ratio and crops only the excess source edges needed
 * to fill the target surface.
 */
export function getCoverUvScale(
  surfaceWidth: number,
  surfaceHeight: number,
  imageWidth: number,
  imageHeight: number,
): [number, number] {
  const safeSurfaceWidth = positiveFinite(surfaceWidth, 16);
  const safeSurfaceHeight = positiveFinite(surfaceHeight, 9);
  const safeImageWidth = positiveFinite(imageWidth, 1);
  const safeImageHeight = positiveFinite(imageHeight, 1);
  const surfaceRatio = safeSurfaceWidth / safeSurfaceHeight;
  const imageRatio = safeImageWidth / safeImageHeight;

  return surfaceRatio > imageRatio
    ? [1, imageRatio / surfaceRatio]
    : [surfaceRatio / imageRatio, 1];
}

/**
 * Preserves the host display aspect ratio and caps the GPU canvas at the
 * 1920×1080 Full-HD reference surface.
 */
export function getRenderSurfaceSize(
  cssWidth: number,
  cssHeight: number,
  devicePixelRatio: number,
  maxWidth = 1920,
  maxHeight = 1080,
): RenderSurfaceSize {
  const width = positiveFinite(cssWidth, 1);
  const height = positiveFinite(cssHeight, 1);
  const pixelRatio = positiveFinite(devicePixelRatio, 1);
  const widthLimit = positiveFinite(maxWidth, 1920);
  const heightLimit = positiveFinite(maxHeight, 1080);
  const scale = Math.min(pixelRatio, widthLimit / width, heightLimit / height);

  return {
    width: Math.max(1, Math.min(widthLimit, Math.round(width * scale))),
    height: Math.max(1, Math.min(heightLimit, Math.round(height * scale))),
  };
}
