import { useCallback, useEffect, useRef, useState } from "react";
import { useGoogleAuth } from "../auth/useGoogleAuth";
import type { AuthState, GoogleAuth } from "../auth/google";
import { DriveError, isAbortError } from "../drive/api";
import { loadKey, type GallerySource } from "../drive/url";
import { getPrivateDriveClient, loadGallery } from "../sources/load";
import type { LoadedGallery } from "../sources/types";

export type GalleryState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; gallery: LoadedGallery }
  | { status: "error"; error: DriveError };

export function toDriveError(error: unknown): DriveError {
  if (error instanceof DriveError) return error;
  if (isAbortError(error)) return new DriveError("aborted");
  return new DriveError("unknown", { detail: (error as Error)?.message });
}

export interface GalleryLoad {
  reload: () => void;
  /** "private" when the source is a private Drive gallery. */
  access: "public" | "private";
  /** Google sign-in state (meaningful for private galleries). */
  auth: AuthState & { auth: GoogleAuth };
  /** Private gallery that cannot load until the visitor connects (or reconnects). */
  needsAuth: boolean;
  /**
   * Changes whenever a new access token arrives, so images that failed with an
   * expired token can retry after reconnecting.
   */
  authEpoch: number;
}

/**
 * Loads a gallery source; re-runs when the source changes or `reload()` is called.
 *
 * Private galleries wait for a Google token, start over when the session
 * changes (switch account / disconnect: all private data is released), keep
 * showing loaded photos while a token is merely expired, and re-check folder
 * access after a reconnect (a different account may have been chosen).
 */
export function useGallery(source: GallerySource | null): GalleryState & GalleryLoad {
  const isPrivate = source?.kind === "drive" && source.access === "private";
  const auth = useGoogleAuth({ preload: isPrivate });
  const [state, setState] = useState<GalleryState>(source ? { status: "loading" } : { status: "idle" });
  const [nonce, setNonce] = useState(0);
  const key = source ? `${loadKey(source)}${isPrivate ? `#${auth.sessionId}` : ""}` : null;
  const authenticated = auth.status === "authenticated";
  const canLoad = !isPrivate || authenticated;
  const current = useRef<LoadedGallery | null>(null);
  /** `${key}|${nonce}` of the gallery in `current`. */
  const loadedFor = useRef<string | null>(null);

  useEffect(() => {
    if (!source) {
      setState({ status: "idle" });
      return;
    }
    if (isPrivate && !auth.auth.configured) {
      setState({ status: "error", error: new DriveError("privateUnavailable") });
      return;
    }
    if (!canLoad) {
      // An expired token keeps the loaded photos on screen; otherwise wait for sign-in.
      if (!(current.current && auth.status === "expired")) setState({ status: "idle" });
      return;
    }
    // Reconnected within the same session: the gallery is still valid.
    if (current.current && loadedFor.current === `${key}|${nonce}`) return;

    let cancelled = false;
    setState({ status: "loading" });
    loadGallery(source)
      .then((gallery) => {
        if (cancelled) {
          gallery.dispose?.();
          return;
        }
        current.current?.dispose?.();
        current.current = gallery;
        loadedFor.current = `${key}|${nonce}`;
        setState({ status: "ready", gallery });
      })
      .catch((error) => {
        if (!cancelled) setState({ status: "error", error: toDriveError(error) });
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, nonce, canLoad]);

  // A new session (switch account / disconnect) or leaving the page releases all private data.
  useEffect(
    () => () => {
      current.current?.dispose?.();
      current.current = null;
      loadedFor.current = null;
    },
    [key],
  );

  // After reconnecting, confirm that the (possibly different) account still has access.
  const wasExpired = useRef(false);
  useEffect(() => {
    if (!isPrivate || !source || source.kind !== "drive") return;
    if (auth.status === "expired") {
      wasExpired.current = true;
      return;
    }
    if (auth.status !== "authenticated" || !wasExpired.current) return;
    wasExpired.current = false;
    if (!current.current) return;
    getPrivateDriveClient()
      .getFolder({ folderId: source.folderId, resourceKey: source.resourceKey })
      .catch((error) => {
        const driveError = toDriveError(error);
        if (driveError.kind === "aborted") return;
        current.current?.dispose?.();
        current.current = null;
        loadedFor.current = null;
        setState({ status: "error", error: driveError });
      });
  }, [isPrivate, source, auth.status]);

  const reload = useCallback(() => {
    current.current?.dispose?.();
    current.current = null;
    setNonce((n) => n + 1);
  }, []);

  const needsAuth =
    isPrivate &&
    auth.auth.configured &&
    !authenticated &&
    !(auth.status === "expired" && state.status === "ready");

  return { ...state, reload, access: isPrivate ? "private" : "public", auth, needsAuth, authEpoch: auth.expiresAt ?? 0 };
}
