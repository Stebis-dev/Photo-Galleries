/**
 * Google sign-in for private galleries (Google Identity Services, token model).
 *
 * - Browser-only OAuth: one public web client ID, no client secret, no
 *   authorization-code exchange, no refresh tokens.
 * - Requests read-only Drive access (`drive.readonly`), only from a click,
 *   and checks that the scope was actually granted.
 * - The access token lives in memory only (never localStorage, sessionStorage,
 *   IndexedDB, cookies, URLs or logs). It expires after about an hour; the
 *   visitor reconnects with one click. Reloading the page starts unauthenticated.
 * - Every session has an id and an AbortSignal. Switching account or
 *   disconnecting ends the session: in-flight private requests are cancelled
 *   and listeners clear all private data.
 *
 * The GIS library is loaded on demand, so public galleries never load it.
 */

export const DRIVE_READONLY_SCOPE = "https://www.googleapis.com/auth/drive.readonly";
export const GIS_SCRIPT_URL = "https://accounts.google.com/gsi/client";

/** Tokens are treated as expired this long before Google says so. */
const EXPIRY_MARGIN_MS = 60_000;

// ---- Minimal Google Identity Services types --------------------------------

export interface GisTokenResponse {
  access_token?: string;
  expires_in?: number | string;
  scope?: string;
  error?: string;
  error_description?: string;
}

export interface GisTokenClient {
  requestAccessToken(overrides?: { prompt?: string; hint?: string }): void;
}

export interface GisOAuth2 {
  initTokenClient(config: {
    client_id: string;
    scope: string;
    callback: (response: GisTokenResponse) => void;
    error_callback?: (error: { type?: string; message?: string }) => void;
    prompt?: string;
  }): GisTokenClient;
  hasGrantedAllScopes(response: GisTokenResponse, ...scopes: string[]): boolean;
  revoke(token: string, done?: () => void): void;
}

declare global {
  interface Window {
    google?: { accounts?: { oauth2?: GisOAuth2 } };
  }
}

// ---- State -----------------------------------------------------------------

export type AuthStatus = "unconfigured" | "unauthenticated" | "authorizing" | "authenticated" | "expired" | "error";

export type AuthErrorKind = "unconfigured" | "scriptLoadFailed" | "popupBlocked" | "popupClosed" | "scopeDenied" | "consentDenied" | "unknown";

const AUTH_MESSAGES: Record<AuthErrorKind, string> = {
  unconfigured: "Private galleries are not available on this site: no Google sign-in client is configured.",
  scriptLoadFailed: "Google sign-in could not be loaded. Check your connection or content blockers, then try again.",
  popupBlocked: "The Google sign-in window was blocked by the browser. Allow pop-ups for this site and try again.",
  popupClosed: "Google sign-in was cancelled.",
  scopeDenied:
    "Read-only access to Google Drive is needed to show the photos from the shared folder. Connect again and leave the Drive permission ticked.",
  consentDenied: "Access was not granted, so the private gallery cannot be shown.",
  unknown: "Google sign-in failed. Please try again.",
};

export interface AuthError {
  kind: AuthErrorKind;
  message: string;
}

export interface AuthState {
  status: AuthStatus;
  /** Increments whenever the session ends (switch account, disconnect). */
  sessionId: number;
  /** Epoch ms when the current token expires. */
  expiresAt?: number;
  error?: AuthError;
}

export interface GoogleAuthOptions {
  clientId: string | undefined;
  /** Loads the GIS library (injectable for tests). */
  loadGis?: () => Promise<GisOAuth2>;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: unknown) => void;
}

export interface GoogleAuth {
  readonly configured: boolean;
  getState(): AuthState;
  subscribe(listener: (state: AuthState) => void): () => void;
  /** Loads GIS and prepares the token client (call early so clicks can open the popup synchronously). */
  initializeAuth(): Promise<void>;
  /** Opens Google's consent popup. Call from a click handler. */
  requestAccessToken(options?: { selectAccount?: boolean }): Promise<boolean>;
  getAccessToken(): string | null;
  hasValidAccessToken(): boolean;
  /** Google rejected the token (HTTP 401): keep the session, ask to reconnect. */
  invalidate(): void;
  /** Ends the session locally: forgets the token, cancels requests, clears private data. */
  clearSession(): void;
  /** Revokes this app's access on the Google account, then clears the session. */
  disconnectGoogle(): Promise<void>;
  /** Ends the session and connects again, letting the visitor choose an account. */
  switchAccount(): Promise<boolean>;
  sessionId(): number;
  signal(): AbortSignal;
}

function authError(kind: AuthErrorKind): AuthError {
  return { kind, message: AUTH_MESSAGES[kind] };
}

export function createGoogleAuth(options: GoogleAuthOptions): GoogleAuth {
  const clientId = options.clientId?.trim() ?? "";
  const configured = clientId.length > 0;
  const now = options.now ?? (() => Date.now());
  const setTimer = options.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer = options.clearTimer ?? ((id: unknown) => clearTimeout(id as ReturnType<typeof setTimeout>));
  const loadGis = options.loadGis ?? loadGisScript;

  let state: AuthState = { status: configured ? "unauthenticated" : "unconfigured", sessionId: 1, error: configured ? undefined : authError("unconfigured") };
  let token: string | null = null;
  let expiryTimer: unknown = null;
  let controller = new AbortController();
  let gis: GisOAuth2 | null = null;
  let tokenClient: GisTokenClient | null = null;
  let initPromise: Promise<void> | null = null;
  let pending: { resolve: (ok: boolean) => void; previous: AuthStatus } | null = null;
  const listeners = new Set<(state: AuthState) => void>();

  const set = (next: Partial<AuthState>) => {
    state = { ...state, ...next };
    for (const listener of [...listeners]) listener(state);
  };

  const clearExpiry = () => {
    if (expiryTimer != null) clearTimer(expiryTimer);
    expiryTimer = null;
  };

  const settle = (ok: boolean) => {
    const p = pending;
    pending = null;
    p?.resolve(ok);
  };

  const fail = (kind: AuthErrorKind) => {
    // A failed reconnect keeps the (expired) session and its loaded photos;
    // a cancelled first attempt returns to the connect screen.
    const previous = pending?.previous;
    const status: AuthStatus = token ? "authenticated" : previous === "expired" ? "expired" : kind === "popupClosed" ? "unauthenticated" : "error";
    set({ status, error: authError(kind) });
    settle(false);
  };

  const onToken = (response: GisTokenResponse) => {
    if (!pending) return; // stale callback from an ended session
    if (response.error || !response.access_token) {
      fail(response.error === "access_denied" ? "consentDenied" : "unknown");
      return;
    }
    if (!gis?.hasGrantedAllScopes(response, DRIVE_READONLY_SCOPE)) {
      // A token without Drive access is useless; do not keep it.
      gis?.revoke(response.access_token);
      fail("scopeDenied");
      return;
    }
    const seconds = Number(response.expires_in) || 3600;
    const expiresAt = now() + seconds * 1000 - EXPIRY_MARGIN_MS;
    token = response.access_token;
    clearExpiry();
    expiryTimer = setTimer(() => {
      if (token && now() >= expiresAt) {
        token = null;
        set({ status: "expired" });
      }
    }, Math.max(0, expiresAt - now()));
    set({ status: "authenticated", expiresAt, error: undefined });
    settle(true);
  };

  const onPopupError = (error: { type?: string }) => {
    if (!pending) return;
    fail(error?.type === "popup_failed_to_open" ? "popupBlocked" : error?.type === "popup_closed" ? "popupClosed" : "unknown");
  };

  const initializeAuth = () => {
    if (!configured) return Promise.reject(new Error(AUTH_MESSAGES.unconfigured));
    if (!initPromise) {
      initPromise = loadGis()
        .then((library) => {
          gis = library;
          tokenClient = library.initTokenClient({
            client_id: clientId,
            scope: DRIVE_READONLY_SCOPE,
            callback: onToken,
            error_callback: onPopupError,
          });
        })
        .catch((error) => {
          initPromise = null; // allow a retry
          throw error;
        });
    }
    return initPromise;
  };

  const endSession = () => {
    settle(false);
    clearExpiry();
    token = null;
    controller.abort(new DOMException("Google session ended", "AbortError"));
    controller = new AbortController();
  };

  const api: GoogleAuth = {
    configured,
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    initializeAuth,

    async requestAccessToken({ selectAccount = false } = {}) {
      if (!configured) {
        set({ status: "unconfigured", error: authError("unconfigured") });
        return false;
      }
      settle(false);
      const previous = state.status;
      const wasExpired = previous === "expired";
      set({ status: "authorizing", error: undefined });
      const result = new Promise<boolean>((resolve) => {
        pending = { resolve, previous };
      });
      try {
        // Synchronous when GIS is already loaded, so the popup keeps the click's user activation.
        if (!tokenClient) await initializeAuth();
        tokenClient!.requestAccessToken({ prompt: selectAccount ? "select_account" : "" });
      } catch {
        set({ status: wasExpired ? "expired" : "error", error: authError("scriptLoadFailed") });
        settle(false);
      }
      return result;
    },

    getAccessToken() {
      if (!token) return null;
      if (state.expiresAt != null && now() >= state.expiresAt) {
        token = null;
        clearExpiry();
        set({ status: "expired" });
        return null;
      }
      return token;
    },
    hasValidAccessToken: () => api.getAccessToken() !== null,

    invalidate() {
      if (!token && state.status !== "authenticated") return;
      token = null;
      clearExpiry();
      set({ status: "expired" });
    },

    clearSession() {
      endSession();
      set({ status: configured ? "unauthenticated" : "unconfigured", sessionId: state.sessionId + 1, expiresAt: undefined, error: undefined });
    },

    async disconnectGoogle() {
      const current = token;
      api.clearSession();
      if (current && gis) await new Promise<void>((resolve) => gis!.revoke(current, () => resolve()));
    },

    switchAccount() {
      api.clearSession();
      return api.requestAccessToken({ selectAccount: true });
    },

    sessionId: () => state.sessionId,
    signal: () => controller.signal,
  };
  return api;
}

let scriptPromise: Promise<GisOAuth2> | null = null;

/** Injects the official GIS script once, on demand. */
export function loadGisScript(timeoutMs = 15_000): Promise<GisOAuth2> {
  if (window.google?.accounts?.oauth2) return Promise.resolve(window.google.accounts.oauth2);
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<GisOAuth2>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    const timer = window.setTimeout(() => done(new Error("Timed out loading Google sign-in.")), timeoutMs);
    const done = (error?: Error) => {
      window.clearTimeout(timer);
      const oauth2 = window.google?.accounts?.oauth2;
      if (!error && oauth2) resolve(oauth2);
      else {
        script.remove();
        scriptPromise = null;
        reject(error ?? new Error("Google sign-in did not initialise."));
      }
    };
    script.onload = () => done();
    script.onerror = () => done(new Error("Google sign-in could not be loaded."));
    document.head.appendChild(script);
  });
  return scriptPromise;
}

let shared: GoogleAuth | null = null;

/** The app-wide auth instance (one per page). */
export function getGoogleAuth(): GoogleAuth {
  shared ??= createGoogleAuth({ clientId: import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID });
  return shared;
}

export const isPrivateAccessConfigured = () => Boolean((import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID ?? "").trim());
