import { useCallback, useEffect, useState } from "react";
import { DriveError } from "../drive/api";
import { sourceKey, type GallerySource } from "../drive/url";
import { loadGallery } from "../sources/load";
import type { LoadedGallery } from "../sources/types";

export type GalleryState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; gallery: LoadedGallery }
  | { status: "error"; error: DriveError };

export function toDriveError(error: unknown): DriveError {
  return error instanceof DriveError ? error : new DriveError("unknown", { detail: (error as Error)?.message });
}

/** Loads a gallery source; re-runs when the source changes or `reload()` is called. */
export function useGallery(source: GallerySource | null): GalleryState & { reload: () => void } {
  const [state, setState] = useState<GalleryState>(source ? { status: "loading" } : { status: "idle" });
  const [nonce, setNonce] = useState(0);
  const key = source ? sourceKey(source) : null;

  useEffect(() => {
    if (!source) {
      setState({ status: "idle" });
      return;
    }
    let cancelled = false;
    setState({ status: "loading" });
    loadGallery(source)
      .then((gallery) => {
        if (!cancelled) setState({ status: "ready", gallery });
      })
      .catch((error) => {
        if (!cancelled) setState({ status: "error", error: toDriveError(error) });
      });
    return () => {
      cancelled = true;
    };
  }, [key, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { ...state, reload };
}
