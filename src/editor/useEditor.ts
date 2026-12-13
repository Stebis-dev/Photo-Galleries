import { useCallback, useEffect, useRef, useState } from "react";
import { createDefaultConfig } from "../config/defaults";
import { configsEqual } from "../config/io";
import type { GalleryConfig } from "../config/types";
import { sourceKey, type GallerySource } from "../drive/url";
import { useGallery } from "../gallery/useGallery";
import { useDebouncedEffect } from "../lib/hooks";
import { prettifyName, sortPhotos } from "../sources/photos";
import { clearDraft, loadDraft, saveDraft } from "./drafts";

const HISTORY_LIMIT = 100;
const COALESCE_MS = 600;

/**
 * Editor state: the working configuration, local draft autosave and
 * undo/redo history. The "baseline" is the published config.json (or the
 * defaults when the folder has none); a draft exists only while the working
 * configuration differs from that baseline.
 */
export function useEditor(source: GallerySource | null) {
  const galleryState = useGallery(source);
  const gallery = galleryState.status === "ready" ? galleryState.gallery : null;
  const key = source ? sourceKey(source) : null;

  const [config, setConfigState] = useState<GalleryConfig | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [restoredDraft, setRestoredDraft] = useState(false);
  const [storageAvailable, setStorageAvailable] = useState(true);
  const past = useRef<GalleryConfig[]>([]);
  const future = useRef<GalleryConfig[]>([]);
  const lastChange = useRef(0);
  const [, forceHistory] = useState(0);

  useEffect(() => {
    past.current = [];
    future.current = [];
    if (!gallery || !key) {
      setConfig(null);
      return;
    }
    const draft = loadDraft(key);
    if (draft && !configsEqual(draft.config, gallery.config)) {
      setConfig(draft.config);
      setSavedAt(draft.savedAt);
      setRestoredDraft(true);
    } else {
      if (draft) clearDraft(key);
      setConfig(gallery.config);
      setSavedAt(null);
      setRestoredDraft(false);
    }
  }, [gallery, key]);

  useDebouncedEffect(
    () => {
      if (!config || !gallery || !key) return;
      if (configsEqual(config, gallery.config)) {
        clearDraft(key);
        setSavedAt(null);
      } else {
        const ok = saveDraft(key, config, undefined, undefined, source?.kind === "drive" ? source.access : "public");
        setStorageAvailable(ok);
        if (ok) setSavedAt(Date.now());
      }
    },
    [config],
    400,
  );

  // The working config is mirrored in a ref so updates are computed without
  // side effects inside React state updaters (safe under StrictMode).
  const current = useRef<GalleryConfig | null>(null);
  const setConfig = useCallback((next: GalleryConfig | null) => {
    current.current = next;
    setConfigState(next);
  }, []);
  useEffect(() => {
    current.current = config;
  }, [config]);

  const pushHistory = useCallback((prev: GalleryConfig, coalesce: boolean) => {
    const now = Date.now();
    if (!(coalesce && now - lastChange.current < COALESCE_MS)) {
      past.current = [...past.current.slice(-HISTORY_LIMIT + 1), prev];
    }
    lastChange.current = now;
    future.current = [];
    forceHistory((n) => n + 1);
  }, []);

  /** Applies a mutation to a copy of the configuration. */
  const update = useCallback(
    (mutate: (draft: GalleryConfig) => void, options: { coalesce?: boolean } = {}) => {
      const prev = current.current;
      if (!prev) return;
      const next = structuredClone(prev);
      mutate(next);
      pushHistory(prev, options.coalesce ?? true);
      setConfig(next);
    },
    [pushHistory, setConfig],
  );

  const replace = useCallback(
    (next: GalleryConfig) => {
      const prev = current.current;
      if (prev) pushHistory(prev, false);
      setConfig(next);
    },
    [pushHistory, setConfig],
  );

  const undo = useCallback(() => {
    const now = current.current;
    const previous = past.current.at(-1);
    if (!previous || !now) return;
    past.current = past.current.slice(0, -1);
    future.current = [now, ...future.current];
    lastChange.current = 0;
    forceHistory((n) => n + 1);
    setConfig(previous);
  }, [setConfig]);

  const redo = useCallback(() => {
    const now = current.current;
    const next = future.current[0];
    if (!next || !now) return;
    future.current = future.current.slice(1);
    past.current = [...past.current, now];
    lastChange.current = 0;
    forceHistory((n) => n + 1);
    setConfig(next);
  }, [setConfig]);

  const discardDraft = useCallback(() => {
    if (!gallery || !key) return;
    replace(gallery.config);
    clearDraft(key);
    setSavedAt(null);
    setRestoredDraft(false);
  }, [gallery, key, replace]);

  const resetToDefaults = useCallback(() => {
    if (!gallery) return;
    const first = sortPhotos(gallery.photos, "name", "asc")[0];
    replace(createDefaultConfig({ title: prettifyName(gallery.folderName), coverFileId: first?.id }));
  }, [gallery, replace]);

  return {
    galleryState,
    gallery,
    config,
    update,
    replace,
    undo,
    redo,
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
    savedAt,
    restoredDraft,
    storageAvailable,
    isPublished: Boolean(gallery?.publishedConfig),
    hasChanges: Boolean(config && gallery && !configsEqual(config, gallery.config)),
    discardDraft,
    resetToDefaults,
    reload: galleryState.reload,
  };
}

export type EditorApi = ReturnType<typeof useEditor>;
