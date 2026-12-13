import { createLimiter } from "../lib/limiter";

/**
 * Loads private Drive images for one gallery and one Google session.
 *
 * An `<img>` cannot send an OAuth header, so private photos are downloaded
 * with the visitor's token (`alt=media`), turned into a Blob and shown via an
 * object URL. This module keeps that affordable:
 * - at most `maxConcurrent` downloads at a time (default 4);
 * - one download per file, shared by tiles, the cover and the lightbox;
 * - reference counting: an object URL that is on screen is never revoked;
 * - a bounded LRU of unused blobs (count and bytes), revoked when evicted;
 * - cancellation when every requester has gone (unmounted tile, navigation)
 *   and when the loader is disposed (gallery closed, account switched).
 *
 * Nothing is written to persistent storage.
 */

export type ThumbnailSupport = "unknown" | "works" | "fails";

export interface PrivateImageRef {
  fileId: string;
  resourceKey?: string;
}

export interface LoadedImage {
  url: string;
  /** Call when the image is no longer displayed. Idempotent. */
  release(): void;
}

export interface PrivateImageLoaderOptions {
  download(ref: PrivateImageRef, signal: AbortSignal): Promise<Blob>;
  maxConcurrent?: number;
  maxEntries?: number;
  maxBytes?: number;
  createObjectURL?: (blob: Blob) => string;
  revokeObjectURL?: (url: string) => void;
}

export interface PrivateImageLoader {
  acquire(ref: PrivateImageRef, signal?: AbortSignal): Promise<LoadedImage>;
  /** Object URL if the image is already in memory (no download). */
  peek(fileId: string): string | null;
  /** Whether Drive thumbnail links display for this session (probed once by the cover). */
  thumbnails: ThumbnailSupport;
  setThumbnails(value: ThumbnailSupport): void;
  dispose(): void;
  readonly stats: { entries: number; bytes: number; active: number; pending: number };
}

interface Entry {
  promise: Promise<string>;
  controller: AbortController;
  url: string | null;
  bytes: number;
  refs: number;
  waiting: number;
  lastUsed: number;
}

const abortError = () => new DOMException("Aborted", "AbortError");

export function createPrivateImageLoader(options: PrivateImageLoaderOptions): PrivateImageLoader {
  const limiter = createLimiter(options.maxConcurrent ?? 4);
  const maxEntries = options.maxEntries ?? 60;
  const maxBytes = options.maxBytes ?? 400 * 1024 * 1024;
  const createUrl = options.createObjectURL ?? ((blob: Blob) => URL.createObjectURL(blob));
  const revokeUrl = options.revokeObjectURL ?? ((url: string) => URL.revokeObjectURL(url));
  const entries = new Map<string, Entry>();
  let disposed = false;
  let clock = 0;
  let thumbnails: ThumbnailSupport = "unknown";

  const remove = (fileId: string, entry: Entry) => {
    if (entries.get(fileId) === entry) entries.delete(fileId);
    entry.controller.abort();
    if (entry.url) revokeUrl(entry.url);
    entry.url = null;
  };

  const evict = () => {
    let bytes = 0;
    for (const e of entries.values()) bytes += e.bytes;
    if (entries.size <= maxEntries && bytes <= maxBytes) return;
    const unused = [...entries.entries()].filter(([, e]) => e.refs === 0 && e.waiting === 0 && e.url).sort((a, b) => a[1].lastUsed - b[1].lastUsed);
    for (const [id, e] of unused) {
      if (entries.size <= maxEntries && bytes <= maxBytes) break;
      bytes -= e.bytes;
      remove(id, e);
    }
  };

  const start = (ref: PrivateImageRef): Entry => {
    const controller = new AbortController();
    const entry: Entry = { controller, url: null, bytes: 0, refs: 0, waiting: 0, lastUsed: ++clock, promise: Promise.resolve("") };
    entry.promise = (async () => {
      const release = await limiter.acquire(controller.signal);
      try {
        if (controller.signal.aborted) throw abortError();
        const blob = await options.download(ref, controller.signal);
        if (controller.signal.aborted || disposed) throw abortError();
        entry.bytes = blob.size;
        entry.url = createUrl(blob);
        return entry.url;
      } finally {
        release();
      }
    })();
    // Failed downloads are not cached: a later attempt (e.g. after reconnecting) retries.
    entry.promise.catch(() => {
      if (entries.get(ref.fileId) === entry) entries.delete(ref.fileId);
    });
    entries.set(ref.fileId, entry);
    return entry;
  };

  return {
    get thumbnails() {
      return thumbnails;
    },
    setThumbnails(value) {
      if (thumbnails === "unknown") thumbnails = value;
    },

    async acquire(ref, signal) {
      if (disposed) throw abortError();
      if (signal?.aborted) throw abortError();
      const entry = entries.get(ref.fileId) ?? start(ref);
      entry.waiting += 1;
      entry.lastUsed = ++clock;

      // Resolves with the download, or rejects as soon as this requester gives
      // up. If nobody else wants the file any more, the download is stopped.
      const url = await new Promise<string>((resolve, reject) => {
        let settled = false;
        const finish = () => {
          settled = true;
          entry.waiting -= 1;
          signal?.removeEventListener("abort", onAbort);
        };
        const onAbort = () => {
          if (settled) return;
          finish();
          if (entry.waiting === 0 && entry.refs === 0 && !entry.url) remove(ref.fileId, entry);
          reject(abortError());
        };
        signal?.addEventListener("abort", onAbort, { once: true });
        entry.promise.then(
          (value) => {
            if (settled) return;
            finish();
            resolve(value);
          },
          (error) => {
            if (settled) return;
            finish();
            reject(error);
          },
        );
      });
      if (entries.get(ref.fileId) !== entry || !entry.url) throw abortError();

      entry.refs += 1;
      entry.lastUsed = ++clock;
      evict();
      let released = false;
      return {
        url,
        release() {
          if (released) return;
          released = true;
          entry.refs -= 1;
          entry.lastUsed = ++clock;
          evict();
        },
      };
    },

    peek(fileId) {
      const entry = entries.get(fileId);
      return entry?.url ?? null;
    },

    dispose() {
      disposed = true;
      for (const [id, entry] of [...entries.entries()]) remove(id, entry);
    },

    get stats() {
      let bytes = 0;
      for (const e of entries.values()) bytes += e.bytes;
      return { entries: entries.size, bytes, active: limiter.active, pending: limiter.pending };
    },
  };
}
