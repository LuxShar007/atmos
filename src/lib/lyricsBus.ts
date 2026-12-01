type LyricsUpdateListener = (trackKey: string) => void;

const listeners = new Set<LyricsUpdateListener>();

export function publishLyricsUpdated(trackKey: string): void {
  for (const listener of listeners) {
    listener(trackKey);
  }
}

export function subscribeLyricsUpdated(listener: LyricsUpdateListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
