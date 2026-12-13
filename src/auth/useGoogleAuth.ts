import { useEffect, useSyncExternalStore } from "react";
import { getGoogleAuth, type AuthState, type GoogleAuth } from "./google";

/** Subscribes a component to the app-wide Google auth state. */
export function useGoogleAuth(options: { preload?: boolean } = {}): AuthState & { auth: GoogleAuth } {
  const auth = getGoogleAuth();
  const state = useSyncExternalStore(auth.subscribe, auth.getState, auth.getState);
  // Loading GIS before the click lets the popup open synchronously (no popup blocker).
  useEffect(() => {
    if (options.preload && auth.configured) auth.initializeAuth().catch(() => undefined);
  }, [auth, options.preload]);
  return { ...state, auth };
}
