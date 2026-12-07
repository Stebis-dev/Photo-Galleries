import { createLimiter, type Limiter } from "../lib/limiter";
import { isValidDriveId, type DriveFolderRef } from "./url";

/**
 * Google Drive API v3 client for publicly shared folders.
 *
 * Uses only an API key (no OAuth): every request is anonymous and therefore
 * only sees files shared with "Anyone with the link". Features:
 * - pagination of `files.list`;
 * - de-duplication of identical in-flight requests;
 * - a small concurrency limit;
 * - retries with exponential back-off for rate limits and transient errors;
 * - typed, user-presentable errors.
 *
 * The client never writes to Drive. Authenticated saving can be added later by
 * passing an OAuth access token to a sibling client with the same interface.
 */

export const DRIVE_API = "https://www.googleapis.com/drive/v3";
const FOLDER_MIME = "application/vnd.google-apps.folder";

export type DriveErrorKind =
  | "missingApiKey"
  | "invalidFolder"
  | "notFound"
  | "notAFolder"
  | "forbidden"
  | "invalidApiKey"
  | "refererBlocked"
  | "apiDisabled"
  | "rateLimited"
  | "networkBlocked"
  | "network"
  | "server"
  | "unknown";

const MESSAGES: Record<DriveErrorKind, string> = {
  missingApiKey: "No Google Drive API key is configured for this site, so Drive folders cannot be loaded. Demo galleries still work.",
  invalidFolder: "That does not look like a Google Drive folder link or ID.",
  notFound: "The folder could not be found. It may have been deleted, or it is not shared with “Anyone with the link”.",
  notAFolder: "The link points to a file, not a folder. Share the whole folder instead.",
  forbidden: "Access to this folder was denied. Make sure it is shared with “Anyone with the link” (Viewer).",
  invalidApiKey: "The site's Google Drive API key is invalid.",
  refererBlocked: "The site's API key is not allowed on this domain. Add this site to the key's HTTP referrer restrictions.",
  apiDisabled: "The Google Drive API is not enabled for this site's Google Cloud project.",
  rateLimited: "Google Drive is receiving too many requests right now. Please try again in a minute.",
  networkBlocked:
    "Google is temporarily blocking file downloads from this network because it saw too many automated-looking requests. It usually clears by itself within a few hours; other networks (e.g. mobile data) are not affected.",
  network: "Could not reach Google Drive. Check your internet connection and try again.",
  server: "Google Drive returned a temporary error. Please try again shortly.",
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
  get retryable(): boolean {
    return this.kind === "rateLimited" || this.kind === "server" || this.kind === "network";
  }
  /** Message without technical detail, for visitors. */
  get friendlyMessage(): string {
    return MESSAGES[this.kind];
  }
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

/** Maps an HTTP status and Google error payload (or raw HTML body) to a typed DriveError. */
export function classifyDriveError(status: number, body: unknown, rawText = ""): DriveError {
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
  if (status === 404 || has("notFound")) return new DriveError("notFound", { status, reason, detail });
  if (status === 401 || status === 403) return new DriveError("forbidden", { status, reason, detail });
  if (status === 400 && has("invalid", "invalidParameter", "badRequest")) {
    return new DriveError("invalidFolder", { status, reason, detail });
  }
  if (status >= 500 || has("backendError", "internalError")) return new DriveError("server", { status, reason, detail });
  return new DriveError("unknown", { status, reason, detail });
}

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  createdTime?: string;
  modifiedTime?: string;
  thumbnailLink?: string;
  webContentLink?: string;
  resourceKey?: string;
  hasThumbnail?: boolean;
  imageMediaMetadata?: {
    width?: number;
    height?: number;
    rotation?: number;
    time?: string;
  };
}

export interface DriveFolder {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  resourceKey?: string;
}

export interface DriveClientOptions {
  apiKey: string;
  fetch?: typeof fetch;
  maxRetries?: number;
  baseDelayMs?: number;
  maxConcurrent?: number;
  sleep?: (ms: number) => Promise<void>;
}

const FILE_FIELDS =
  "id,name,mimeType,size,createdTime,modifiedTime,thumbnailLink,webContentLink,resourceKey,hasThumbnail,imageMediaMetadata(width,height,rotation,time)";

export interface DriveClient {
  readonly apiKey: string;
  getFolder(ref: DriveFolderRef): Promise<DriveFolder>;
  listFolder(ref: DriveFolderRef): Promise<DriveFile[]>;
  fetchText(fileId: string, options?: { resourceKey?: string; folder?: DriveFolderRef }): Promise<string>;
}

export function createDriveClient(options: DriveClientOptions): DriveClient {
  const { apiKey } = options;
  const doFetch = options.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const maxRetries = options.maxRetries ?? 3;
  const baseDelay = options.baseDelayMs ?? 600;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const limiter: Limiter = createLimiter(options.maxConcurrent ?? 4);
  const inflight = new Map<string, Promise<unknown>>();

  const resourceKeyHeader = (pairs: Array<[string, string | undefined]>) => {
    const value = pairs
      .filter((p): p is [string, string] => Boolean(p[1]))
      .map(([id, key]) => `${id}/${key}`)
      .join(",");
    return value ? { "X-Goog-Drive-Resource-Keys": value } : undefined;
  };

  async function requestOnce(url: string, headers: Record<string, string> | undefined, as: "json" | "text") {
    let response: Response;
    try {
      response = await limiter.run(() =>
        doFetch(url, { headers, cache: "no-store", referrerPolicy: "strict-origin-when-cross-origin" }),
      );
    } catch (error) {
      throw new DriveError("network", { detail: (error as Error)?.message });
    }
    if (!response.ok) {
      let text = "";
      let body: unknown = null;
      try {
        text = await response.text();
        body = JSON.parse(text);
      } catch {
        /* non-JSON error bodies, e.g. Google's HTML block page */
      }
      throw classifyDriveError(response.status, body, text);
    }
    return as === "json" ? response.json() : response.text();
  }

  async function request<T>(url: string, headers?: Record<string, string>, as: "json" | "text" = "json"): Promise<T> {
    const key = `${as} ${url} ${JSON.stringify(headers ?? {})}`;
    const existing = inflight.get(key);
    if (existing) return existing as Promise<T>;
    const promise = (async () => {
      for (let attempt = 0; ; attempt += 1) {
        try {
          return (await requestOnce(url, headers, as)) as T;
        } catch (error) {
          const driveError = error instanceof DriveError ? error : new DriveError("unknown", { detail: String(error) });
          if (!driveError.retryable || attempt >= maxRetries) throw driveError;
          const delay = baseDelay * 2 ** attempt * (0.75 + Math.random() * 0.5);
          await sleep(delay);
        }
      }
    })().finally(() => inflight.delete(key));
    inflight.set(key, promise);
    return promise;
  }

  const ensureKey = () => {
    if (!apiKey) throw new DriveError("missingApiKey");
  };
  const ensureId = (id: string) => {
    if (!isValidDriveId(id)) throw new DriveError("invalidFolder");
  };

  return {
    apiKey,

    async getFolder(ref) {
      ensureKey();
      ensureId(ref.folderId);
      const url = new URL(`${DRIVE_API}/files/${encodeURIComponent(ref.folderId)}`);
      url.searchParams.set("fields", "id,name,mimeType,modifiedTime,resourceKey");
      url.searchParams.set("supportsAllDrives", "true");
      url.searchParams.set("key", apiKey);
      const folder = await request<DriveFolder>(url.toString(), resourceKeyHeader([[ref.folderId, ref.resourceKey]]));
      if (folder.mimeType !== FOLDER_MIME) throw new DriveError("notAFolder");
      return folder;
    },

    async listFolder(ref) {
      ensureKey();
      ensureId(ref.folderId);
      const files: DriveFile[] = [];
      let pageToken: string | undefined;
      let pages = 0;
      do {
        const url = new URL(`${DRIVE_API}/files`);
        url.searchParams.set("q", `'${ref.folderId}' in parents and trashed = false`);
        url.searchParams.set("fields", `nextPageToken,files(${FILE_FIELDS})`);
        url.searchParams.set("pageSize", "1000");
        url.searchParams.set("supportsAllDrives", "true");
        url.searchParams.set("includeItemsFromAllDrives", "true");
        url.searchParams.set("key", apiKey);
        if (pageToken) url.searchParams.set("pageToken", pageToken);
        const page = await request<{ files?: DriveFile[]; nextPageToken?: string }>(
          url.toString(),
          resourceKeyHeader([[ref.folderId, ref.resourceKey]]),
        );
        files.push(...(page.files ?? []));
        pageToken = page.nextPageToken;
        pages += 1;
      } while (pageToken && pages < 50);
      return files;
    },

    async fetchText(fileId, opts = {}) {
      ensureKey();
      ensureId(fileId);
      const url = new URL(`${DRIVE_API}/files/${encodeURIComponent(fileId)}`);
      url.searchParams.set("alt", "media");
      url.searchParams.set("supportsAllDrives", "true");
      url.searchParams.set("key", apiKey);
      const headers = resourceKeyHeader([
        [fileId, opts.resourceKey],
        [opts.folder?.folderId ?? "", opts.folder?.resourceKey],
      ]);
      return request<string>(url.toString(), headers, "text");
    },
  };
}
