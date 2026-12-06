import { useMemo, useSyncExternalStore } from "react";
import type { GalleryPhoto } from "../sources/types";

/**
 * Some Drive files do not report dimensions. Their real size is learned when
 * a thumbnail loads and stored here, so layouts and the lightbox can use the
 * correct aspect ratio afterwards.
 */
const measured = new Map<string, { width: number; height: number }>();
const listeners = new Set<() => void>();
let version = 0;

export function recordDimensions(id: string, width: number, height: number) {
  if (!width || !height) return;
  const prev = measured.get(id);
  if (prev && Math.abs(prev.width / prev.height - width / height) < 0.01) return;
  measured.set(id, { width, height });
  version += 1;
  listeners.forEach((l) => l());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Photos with measured dimensions applied where the provider had none. */
export function useResolvedPhotos(photos: readonly GalleryPhoto[]): GalleryPhoto[] {
  const v = useSyncExternalStore(subscribe, () => version);
  return useMemo(() => {
    void v;
    return photos.map((photo) => {
      if (photo.hasDimensions) return photo;
      const m = measured.get(photo.id);
      return m ? { ...photo, width: m.width, height: m.height } : photo;
    });
  }, [photos, v]);
}
