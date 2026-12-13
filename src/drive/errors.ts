/**
 * Typed, user-presentable Google Drive errors.
 *
 * HTTP 403 means many different things at Google (rate limits, missing
 * permissions, disabled APIs, blocked referrers, download restrictions…), so
 * errors are classified by Google's `reason` codes, not only by status.
 */

export type DriveMode = "public" | "private";

export type DriveErrorKind =
  | "missingApiKey"
  | "invalidFolder"
  | "notFound"
  | "notAFolder"
  | "trashed"
  | "forbidden"
  | "invalidApiKey"
  | "refererBlocked"
  | "apiDisabled"
  | "rateLimited"
  | "networkBlocked"
  | "network"
  | "server"
  // Private (OAuth) galleries:
  | "authRequired"
  | "privateUnavailable"
  | "unauthorized"
  | "accessDenied"
  | "downloadRestricted"
  | "aborted"
  | "unknown";

const MESSAGES: Record<DriveErrorKind, string> = {
  missingApiKey: "No Google Drive API key is configured for this site, so public Drive folders cannot be loaded. Demo galleries still work.",
  invalidFolder: "That does not look like a Google Drive folder link or ID.",
  notFound: "The folder could not be found. It may have been deleted, or it is not shared with “Anyone with the link”.",
  notAFolder: "The link points to a file, not a folder. Share the whole folder instead.",
  trashed: "This folder is in its owner's Google Drive trash, so the gallery is no longer available.",
  forbidden: "Access to this folder was denied. Make sure it is shared with “Anyone with the link” (Viewer).",
  invalidApiKey: "The site's Google Drive API key is invalid.",
  refererBlocked: "The site's API key is not allowed on this domain. Add this site to the key's HTTP referrer restrictions.",
  apiDisabled: "The Google Drive API is not enabled for this site's Google Cloud project.",
  rateLimited: "Google Drive is receiving too many requests right now. Please try again in a minute.",
  networkBlocked:
    "Google is temporarily blocking file downloads from this network because it saw too many automated-looking requests. It usually clears by itself within a few hours; other networks (e.g. mobile data) are not affected.",
  network: "Could not reach Google Drive. Check your internet connection and try again.",
  server: "Google Drive returned a temporary error. Please try again shortly.",
  authRequired: "Connect your Google account to view this private gallery.",
  privateUnavailable: "Private galleries are not available on this site, because Google sign-in has not been configured by its owner.",
  unauthorized: "Your Google session has expired or was revoked. Reconnect to continue.",
  accessDenied:
    "You don't have access to this gallery. Make sure you're using the Google account that the gallery owner has shared this folder with.",
  downloadRestricted: "The owner has restricted downloading this file, so it cannot be shown here.",
  aborted: "The request was cancelled.",
  unknown: "Google Drive returned an unexpected error.",
};

export class DriveError extends Error {
  readonly kind: DriveErrorKind;
  readonly status?: number;
  readonly reason?: string;
  constructor(kind: DriveErrorKind, options: { status?: number; reason?: string; detail?: string } = {}) {
    super(options.detail ? `${MESSAGES[kind]} (${options.detail})` : MESSAGES[kind]);
    this.name = "DriveError";
    this.kind = kind;
    this.status = options.status;
    this.reason = options.reason;
  }
  /** Transient failures worth a bounded retry. Never auth or permission errors. */
  get retryable(): boolean {
    return this.kind === "rateLimited" || this.kind === "server" || this.kind === "network";
  }
  /** Message without technical detail, for visitors. */
  get friendlyMessage(): string {
    return MESSAGES[this.kind];
  }
}

export function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DriveError && error.kind === "aborted") ||
    (typeof error === "object" && error !== null && (error as { name?: string }).name === "AbortError")
  );
}

interface GoogleErrorBody {
  error?: {
    code?: number;
    message?: string;
    status?: string;
    errors?: Array<{ reason?: string; message?: string }>;
    details?: Array<{ reason?: string; "@type"?: string }>;
  };
}

/**
 * Google's anti-abuse interstitial ("We're sorry... your computer or network
 * may be sending automated queries"). It is an HTML page, not an API error,
 * and is tied to the visitor's IP address rather than to the API key.
 */
export function isGoogleBlockPage(text: string): boolean {
  return /automated queries|unusual traffic|<title>\s*Sorry\.\.\.\s*<\/title>/i.test(text);
}

/**
 * Maps an HTTP status and Google error payload (or raw HTML body) to a typed
 * DriveError. Only Google's reason codes and status are used; the raw
 * response is never put into the message shown to visitors.
 */
export function classifyDriveError(status: number, body: unknown, rawText = "", mode: DriveMode = "public"): DriveError {
  if ((status === 403 || status === 429) && body == null && isGoogleBlockPage(rawText)) {
    return new DriveError("networkBlocked", { status, reason: "automatedQueries" });
  }
  const err = (body as GoogleErrorBody | null)?.error;
  const reasons = [
    ...(err?.errors ?? []).map((e) => e.reason ?? ""),
    ...(err?.details ?? []).map((d) => d.reason ?? ""),
    err?.status ?? "",
  ].filter(Boolean);
  const message = err?.message ?? "";
  const has = (...values: string[]) => reasons.some((r) => values.includes(r));
  const detail = message || undefined;
  const reason = reasons[0];

  if (has("rateLimitExceeded", "userRateLimitExceeded", "RESOURCE_EXHAUSTED", "RATE_LIMIT_EXCEEDED", "dailyLimitExceeded", "quotaExceeded") || status === 429) {
    return new DriveError("rateLimited", { status, reason, detail });
  }
  if (has("API_KEY_HTTP_REFERRER_BLOCKED", "API_KEY_SERVICE_BLOCKED") || /referer|referrer/i.test(message)) {
    return new DriveError("refererBlocked", { status, reason, detail });
  }
  if (has("keyInvalid", "API_KEY_INVALID") || /api key not valid/i.test(message)) {
    return new DriveError("invalidApiKey", { status, reason, detail });
  }
  if (has("accessNotConfigured", "SERVICE_DISABLED")) {
    return new DriveError("apiDisabled", { status, reason, detail });
  }
  // Expired, revoked or under-scoped OAuth token.
  if (status === 401 || has("authError", "UNAUTHENTICATED", "insufficientScopes", "ACCESS_TOKEN_SCOPE_INSUFFICIENT")) {
    return new DriveError(mode === "private" ? "unauthorized" : "forbidden", { status, reason, detail });
  }
  if (has("cannotDownloadFile", "cannotDownloadAbusiveFile", "downloadQuotaExceeded")) {
    return new DriveError("downloadRestricted", { status, reason, detail });
  }
  // Drive answers 404 for files the signed-in account may not see, so in
  // private mode "not found" and "no permission" are the same situation.
  if (status === 404 || has("notFound")) {
    return new DriveError(mode === "private" ? "accessDenied" : "notFound", { status, reason, detail });
  }
  if (status === 403) return new DriveError(mode === "private" ? "accessDenied" : "forbidden", { status, reason, detail });
  if (status === 400 && has("invalid", "invalidParameter", "badRequest")) {
    return new DriveError("invalidFolder", { status, reason, detail });
  }
  if (status >= 500 || has("backendError", "internalError")) return new DriveError("server", { status, reason, detail });
  return new DriveError("unknown", { status, reason, detail });
}
