import { DriveError, type DriveMode } from "./errors";

/**
 * Authentication strategies for the Drive client. Gallery code never sees
 * them: it receives a DriveClient that already knows how to authenticate.
 *
 * Credentials are only ever attached to Google Drive API URLs (see
 * `isTrustedDriveUrl`). URLs that come from config files, thumbnail links or
 * anywhere else are never given an API key or an access token.
 */

export const DRIVE_API_ORIGIN = "https://www.googleapis.com";
export const DRIVE_API_PATH = "/drive/v3/";

export function isTrustedDriveUrl(url: URL | string): boolean {
  try {
    const parsed = typeof url === "string" ? new URL(url) : url;
    return parsed.origin === DRIVE_API_ORIGIN && parsed.pathname.startsWith(DRIVE_API_PATH) && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export interface DriveAuth {
  readonly mode: DriveMode;
  /**
   * Identifies the credentials in use. Changes when the signed-in session
   * changes, so caches and de-duplicated requests never cross sessions.
   */
  sessionKey(): string;
  /** Session-wide signal: aborted when the session ends (switch account, disconnect). */
  sessionSignal(): AbortSignal | undefined;
  /** Adds credentials to a trusted Drive API request. Throws a DriveError when none are available. */
  authorize(url: URL, headers: Record<string, string>): void;
  /** Called when Google rejects the credentials (HTTP 401). */
  onUnauthorized?(): void;
}

/** Anonymous access with the site's browser API key ("Anyone with the link" folders). */
export function publicAuth(apiKey: string): DriveAuth {
  const key = apiKey.trim();
  return {
    mode: "public",
    sessionKey: () => "public",
    sessionSignal: () => undefined,
    authorize(url) {
      if (!key) throw new DriveError("missingApiKey");
      if (!isTrustedDriveUrl(url)) throw new DriveError("unknown", { detail: "Refusing to send credentials to a non-Drive URL." });
      url.searchParams.set("key", key);
    },
  };
}

export interface PrivateSession {
  /** Current OAuth access token, or null when not connected / expired. */
  getAccessToken(): string | null;
  /** Changes whenever the session changes. */
  sessionId(): number;
  signal(): AbortSignal | undefined;
  /** Google rejected the token: forget it so the UI can offer to reconnect. */
  invalidate(): void;
}

/** The visitor's own Google account (OAuth bearer token). Never adds the API key. */
export function privateAuth(session: PrivateSession): DriveAuth {
  return {
    mode: "private",
    sessionKey: () => `private:${session.sessionId()}`,
    sessionSignal: () => session.signal(),
    authorize(url, headers) {
      if (!isTrustedDriveUrl(url)) throw new DriveError("unknown", { detail: "Refusing to send credentials to a non-Drive URL." });
      const token = session.getAccessToken();
      if (!token) throw new DriveError("authRequired");
      url.searchParams.delete("key");
      headers.Authorization = `Bearer ${token}`;
    },
    onUnauthorized: () => session.invalidate(),
  };
}
