const STORAGE_KEY = "atmos.appleOriginalMotionArtwork.enabled";
const CHANGE_EVENT = "atmos:apple-motion-artwork-setting";

export function isAppleOriginalMotionArtworkEnabled(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function setAppleOriginalMotionArtworkEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(enabled));
  } catch {
    // The feature remains opt-in for this session even when storage is unavailable.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function subscribeAppleOriginalMotionArtworkSetting(listener: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, listener);
  return () => window.removeEventListener(CHANGE_EVENT, listener);
}
