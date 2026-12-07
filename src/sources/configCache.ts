/**
 * Browser cache of downloaded config.json files.
 *
 * Reading a file's contents from Drive (`alt=media`) is the request Google
 * rate-limits most aggressively for anonymous visitors, while the folder
 * listing already tells us each file's `modifiedTime`. So the text is kept
 * per file ID and only downloaded again when Drive reports a newer version.
 * A replaced config.json therefore still shows up on the next page load.
 */

export interface CachedConfig {
  modifiedTime: string;
  text: string;
}

export interface ConfigCache {
  get(fileId: string): CachedConfig | null;
  set(fileId: string, entry: CachedConfig): void;
}

const PREFIX = "photo-galleries:config:v1:";
const MAX_TEXT = 1024 * 1024;

export function createConfigCache(storage: Pick<Storage, "getItem" | "setItem"> | null): ConfigCache {
  return {
    get(fileId) {
      if (!storage) return null;
      try {
        const raw = storage.getItem(PREFIX + fileId);
        if (!raw) return null;
        const value = JSON.parse(raw) as Partial<CachedConfig>;
        return typeof value.modifiedTime === "string" && typeof value.text === "string" ? { modifiedTime: value.modifiedTime, text: value.text } : null;
      } catch {
        return null;
      }
    },
    set(fileId, entry) {
      if (!storage || entry.text.length > MAX_TEXT) return;
      try {
        storage.setItem(PREFIX + fileId, JSON.stringify(entry));
      } catch {
        // Storage full or disabled: caching is only an optimisation.
      }
    },
  };
}

/** localStorage-backed cache; a no-op where storage is unavailable. */
export function browserConfigCache(): ConfigCache {
  let storage: Storage | null = null;
  try {
    storage = typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    storage = null;
  }
  return createConfigCache(storage);
}
