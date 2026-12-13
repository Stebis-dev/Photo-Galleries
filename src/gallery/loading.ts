import { createContext } from "react";

/**
 * Load order for a gallery page, to keep the number of requests to Google
 * low and the first impression fast:
 *
 * 1. folder listing + config.json (before anything renders);
 * 2. the cover image (thumbnails are held back until it has loaded or failed);
 * 3. photo tiles, rendered BATCH_SIZE at a time as the visitor scrolls, and
 *    each image only requested once it is close to the viewport.
 */
export const BATCH_SIZE = 20;

/** Thumbnails start anyway if the cover takes longer than this. */
export const COVER_WAIT_MS = 4000;

/** How many photos to render after `current`, never more than `total`. */
export function nextBatchLimit(current: number, total: number, batch = BATCH_SIZE): number {
  return Math.max(0, Math.min(total, Math.max(current, 0) + Math.max(batch, 1)));
}

/**
 * False while non-priority images must wait (the cover is still loading).
 * Defaults to open, so images outside a gallery (e.g. the editor's photo
 * picker) are not affected.
 */
export const ImageGateContext = createContext(true);

/**
 * Changes when a new Google access token arrives (private galleries), so
 * images that failed because the token had expired try again.
 */
export const ImageEpochContext = createContext(0);
