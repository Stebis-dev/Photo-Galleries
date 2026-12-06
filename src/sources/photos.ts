import type { SortBy, SortDirection } from "../config/types";
import type { GalleryPhoto } from "./types";

/** Shared helpers for photo lists. */

export function stripExtension(name: string): string {
  const index = name.lastIndexOf(".");
  return index > 0 ? name.slice(0, index) : name;
}

/** Turns "summer_photoshoot-2026" into "Summer Photoshoot 2026". */
export function prettifyName(name: string): string {
  const cleaned = name.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return cleaned.replace(/\b\p{Ll}/gu, (c) => c.toUpperCase());
}

/** EXIF-style timestamps ("2024:08:16 12:34:56") → ISO; ISO input is passed through. */
export function normaliseTimestamp(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const exif = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(value);
  if (exif) return `${exif[1]}-${exif[2]}-${exif[3]}T${exif[4]}:${exif[5]}:${exif[6]}`;
  return Number.isNaN(Date.parse(value)) ? undefined : value;
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export function sortPhotos(photos: readonly GalleryPhoto[], by: SortBy, direction: SortDirection): GalleryPhoto[] {
  const factor = direction === "desc" ? -1 : 1;
  const time = (p: GalleryPhoto): number => {
    const value = by === "dateTaken" ? p.takenTime ?? p.createdTime : by === "created" ? p.createdTime : p.modifiedTime;
    const parsed = value ? Date.parse(value) : NaN;
    return Number.isNaN(parsed) ? Number.POSITIVE_INFINITY : parsed;
  };
  return [...photos].sort((a, b) => {
    if (by !== "name") {
      const ta = time(a);
      const tb = time(b);
      if (ta !== tb) {
        // Photos without a date always go last, regardless of direction.
        if (!Number.isFinite(ta)) return 1;
        if (!Number.isFinite(tb)) return -1;
        return (ta - tb) * factor;
      }
    }
    return collator.compare(a.name, b.name) * (by === "name" ? factor : 1);
  });
}

/** Rendition sizes requested from storage, so browsers can reuse cached images. */
export const SIZE_BUCKETS = [240, 400, 640, 960, 1280, 1600, 2048, 2560] as const;

export function bucketSize(px: number): number {
  for (const size of SIZE_BUCKETS) if (px <= size) return size;
  return SIZE_BUCKETS[SIZE_BUCKETS.length - 1];
}

/** Longest edge needed to display a photo `displayWidth` CSS pixels wide (optionally cropped to `boxHeight`). */
export function edgeForDisplay(photo: Pick<GalleryPhoto, "width" | "height">, displayWidth: number, boxHeight?: number, dpr = 1): number {
  const ratio = photo.width / photo.height || 1.5;
  // Rendered size when covering the box (or natural size when no box height given).
  let w = displayWidth;
  let h = displayWidth / ratio;
  if (boxHeight && h < boxHeight) {
    h = boxHeight;
    w = boxHeight * ratio;
  }
  return bucketSize(Math.max(w, h) * Math.min(dpr, 2));
}
