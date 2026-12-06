import { serializeConfig } from "../config/io";
import type { GalleryConfig } from "../config/types";
import { parseConfig } from "../config/validate";

/**
 * Local draft persistence. Unfinished editor work is kept in localStorage,
 * keyed by gallery source (e.g. "drive:<folderId>"). Drafts never leave the
 * browser; publishing means exporting config.json and uploading it to Drive.
 */

export interface StoredDraft {
  config: GalleryConfig;
  savedAt: number;
  sourceKey: string;
}

export interface DraftSummary {
  sourceKey: string;
  title: string;
  savedAt: number;
}

const PREFIX = "photo-galleries:draft:v1:";

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

function storage(): StorageLike | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null; // Disabled storage (privacy mode, blocked cookies).
  }
}

export function saveDraft(key: string, config: GalleryConfig, store: StorageLike | null = storage(), now = Date.now()): boolean {
  if (!store) return false;
  try {
    store.setItem(PREFIX + key, JSON.stringify({ savedAt: now, config: JSON.parse(serializeConfig(config)) }));
    return true;
  } catch {
    return false; // Quota exceeded or storage unavailable.
  }
}

export function loadDraft(key: string, store: StorageLike | null = storage()): StoredDraft | null {
  if (!store) return null;
  const raw = store.getItem(PREFIX + key);
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as { savedAt?: unknown; config?: unknown };
    if (typeof value.savedAt !== "number" || typeof value.config !== "object") return null;
    return { config: parseConfig(value.config).config, savedAt: value.savedAt, sourceKey: key };
  } catch {
    return null;
  }
}

export function clearDraft(key: string, store: StorageLike | null = storage()) {
  try {
    store?.removeItem(PREFIX + key);
  } catch {
    /* ignore */
  }
}

export function listDrafts(store: StorageLike | null = storage()): DraftSummary[] {
  if (!store) return [];
  const drafts: DraftSummary[] = [];
  for (let i = 0; i < store.length; i += 1) {
    const storageKey = store.key(i);
    if (!storageKey?.startsWith(PREFIX)) continue;
    const draft = loadDraft(storageKey.slice(PREFIX.length), store);
    if (draft) drafts.push({ sourceKey: draft.sourceKey, title: draft.config.title, savedAt: draft.savedAt });
  }
  return drafts.sort((a, b) => b.savedAt - a.savedAt);
}
