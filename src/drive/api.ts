import { createLimiter, type Limiter } from "../lib/limiter";
import { classifyDriveError, DriveError, type DriveMode } from "./errors";
import { isTrustedDriveUrl, publicAuth, type DriveAuth } from "./strategies";
import { isValidDriveId, type DriveFolderRef } from "./url";

export { classifyDriveError, DriveError, isAbortError, isGoogleBlockPage, type DriveErrorKind, type DriveMode } from "./errors";

/**
 * Google Drive API v3 client (read-only) for public and private galleries.
 *
 * Authentication is delegated to a strategy (`publicAuth` = API key,
 * `privateAuth` = the visitor's OAuth token), so gallery code is identical
 * for both. Features:
 * - pagination of `files.list` with minimal response fields;
 * - de-duplication of identical in-flight requests (per session);
 * - a small concurrency limit;
 * - bounded retries with exponential back-off and jitter for rate limits and
 *   transient errors (never for auth or permission errors);
 * - cancellation (per call and for the whole session);
 * - typed, user-presentable errors.
 *
 * The client never writes to Drive.
 */

export const DRIVE_API = "https://www.googleapis.com/drive/v3";
const FOLDER_MIME = "application/vnd.google-apps.folder";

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
  /** Requested in private mode only. */
  capabilities?: { canDownload?: boolean };
}

export interface DriveFolder {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  resourceKey?: string;
  trashed?: boolean;
}

export interface DriveClientOptions {
  /** Authentication strategy. Defaults to `publicAuth(apiKey)`. */
  auth?: DriveAuth;
  /** Shorthand for `auth: publicAuth(apiKey)`. */
  apiKey?: string;
  fetch?: typeof fetch;
  maxRetries?: number;
  baseDelayMs?: number;
  maxConcurrent?: number;
  sleep?: (ms: number) => Promise<void>;
}

const FILE_FIELDS =
  "id,name,mimeType,size,createdTime,modifiedTime,thumbnailLink,webContentLink,resourceKey,hasThumbnail,imageMediaMetadata(width,height,rotation,time)";
const PRIVATE_FILE_FIELDS = `${FILE_FIELDS},capabilities(canDownload)`;

export interface RequestOptions {
  signal?: AbortSignal;
}

export interface DriveClient {
  readonly mode: DriveMode;
  /** Identifies the credentials in use (changes when the private session changes). */
  sessionKey(): string;
  getFolder(ref: DriveFolderRef, options?: RequestOptions): Promise<DriveFolder>;
  listFolder(ref: DriveFolderRef, options?: RequestOptions): Promise<DriveFile[]>;
  fetchText(fileId: string, options?: RequestOptions & { resourceKey?: string; folder?: DriveFolderRef }): Promise<string>;
  /**
   * Downloads a file's content (`alt=media`) with the private session's
   * credentials. Not available in public mode: mass anonymous downloads get
   * visitors' networks blocked by Google.
   */
  downloadBlob(fileId: string, options?: RequestOptions & { resourceKey?: string; folder?: DriveFolderRef }): Promise<Blob>;
}

function anySignal(signals: Array<AbortSignal | undefined>): AbortSignal | undefined {
  const list = signals.filter((s): s is AbortSignal => Boolean(s));
  if (list.length <= 1) return list[0];
  if (typeof AbortSignal.any === "function") return AbortSignal.any(list);
  const controller = new AbortController();
  for (const s of list) {
    if (s.aborted) controller.abort(s.reason);
    else s.addEventListener("abort", () => controller.abort(s.reason), { once: true });
  }
  return controller.signal;
}

export function createDriveClient(options: DriveClientOptions): DriveClient {
  const auth = options.auth ?? publicAuth(options.apiKey ?? "");
  const doFetch = options.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const maxRetries = options.maxRetries ?? 3;
  const baseDelay = options.baseDelayMs ?? 600;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const limiter: Limiter = createLimiter(options.maxConcurrent ?? 4);
  const inflight = new Map<string, Promise<unknown>>();

  const resourceKeyHeader = (pairs: Array<[string, string | undefined]>): Record<string, string> => {
    const value = pairs
      .filter((p): p is [string, string] => Boolean(p[0] && p[1]))
      .map(([id, key]) => `${id}/${key}`)
      .join(",");
    return value ? { "X-Goog-Drive-Resource-Keys": value } : {};
  };

  type As = "json" | "text" | "blob";

  async function requestOnce(base: URL, extraHeaders: Record<string, string>, as: As, signal: AbortSignal | undefined, useLimiter: boolean) {
    if (signal?.aborted) throw new DriveError("aborted");
    // Credentials are added per attempt (a reconnect may have replaced the token).
    const url = new URL(base);
    const headers = { ...extraHeaders };
    if (!isTrustedDriveUrl(url)) throw new DriveError("unknown", { detail: "Refusing to call a non-Drive URL." });
    auth.authorize(url, headers);

    let response: Response;
    try {
      const run = () => doFetch(url.toString(), { headers, signal, cache: "no-store", referrerPolicy: "strict-origin-when-cross-origin" });
      response = await (useLimiter ? limiter.run(run) : run());
    } catch (error) {
      if (signal?.aborted || (error as { name?: string })?.name === "AbortError") throw new DriveError("aborted");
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
      const error = classifyDriveError(response.status, body, text, auth.mode);
      if (error.kind === "unauthorized") auth.onUnauthorized?.();
      throw error;
    }
    return as === "json" ? response.json() : as === "text" ? response.text() : response.blob();
  }

  async function withRetries<T>(attemptOnce: () => Promise<T>, signal: AbortSignal | undefined): Promise<T> {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await attemptOnce();
      } catch (error) {
        const driveError = error instanceof DriveError ? error : new DriveError("unknown", { detail: String(error) });
        if (!driveError.retryable || attempt >= maxRetries || signal?.aborted) throw driveError;
        const delay = baseDelay * 2 ** attempt * (0.75 + Math.random() * 0.5);
        await sleep(delay);
        if (signal?.aborted) throw new DriveError("aborted");
      }
    }
  }

  /** Metadata/text requests: de-duplicated per session, session-cancellable. */
  function request<T>(url: URL, headers: Record<string, string>, as: "json" | "text" = "json"): Promise<T> {
    // The key never contains credentials; it is scoped to the session instead.
    const key = `${auth.sessionKey()} ${as} ${url} ${JSON.stringify(headers)}`;
    const existing = inflight.get(key);
    if (existing) return existing as Promise<T>;
    const signal = auth.sessionSignal();
    const promise = withRetries(() => requestOnce(url, headers, as, signal, true) as Promise<T>, signal).finally(() => inflight.delete(key));
    inflight.set(key, promise);
    return promise;
  }

  const ensureId = (id: string) => {
    if (!isValidDriveId(id)) throw new DriveError("invalidFolder");
  };

  const fileUrl = (id: string) => new URL(`${DRIVE_API}/files/${encodeURIComponent(id)}`);

  return {
    mode: auth.mode,
    sessionKey: () => auth.sessionKey(),

    async getFolder(ref) {
      ensureId(ref.folderId);
      const url = fileUrl(ref.folderId);
      url.searchParams.set("fields", "id,name,mimeType,modifiedTime,resourceKey,trashed");
      url.searchParams.set("supportsAllDrives", "true");
      const folder = await request<DriveFolder>(url, resourceKeyHeader([[ref.folderId, ref.resourceKey]]));
      if (folder.mimeType !== FOLDER_MIME) throw new DriveError("notAFolder");
      if (folder.trashed) throw new DriveError("trashed");
      return folder;
    },

    async listFolder(ref) {
      ensureId(ref.folderId);
      const files: DriveFile[] = [];
      let pageToken: string | undefined;
      let pages = 0;
      do {
        const url = new URL(`${DRIVE_API}/files`);
        url.searchParams.set("q", `'${ref.folderId}' in parents and trashed = false`);
        url.searchParams.set("fields", `nextPageToken,files(${auth.mode === "private" ? PRIVATE_FILE_FIELDS : FILE_FIELDS})`);
        url.searchParams.set("pageSize", "1000");
        url.searchParams.set("supportsAllDrives", "true");
        url.searchParams.set("includeItemsFromAllDrives", "true");
        if (pageToken) url.searchParams.set("pageToken", pageToken);
        const page = await request<{ files?: DriveFile[]; nextPageToken?: string }>(url, resourceKeyHeader([[ref.folderId, ref.resourceKey]]));
        files.push(...(page.files ?? []));
        pageToken = page.nextPageToken;
        pages += 1;
      } while (pageToken && pages < 50);
      return files;
    },

    async fetchText(fileId, opts = {}) {
      ensureId(fileId);
      const url = fileUrl(fileId);
      url.searchParams.set("alt", "media");
      url.searchParams.set("supportsAllDrives", "true");
      const headers = resourceKeyHeader([
        [fileId, opts.resourceKey],
        [opts.folder?.folderId ?? "", opts.folder?.resourceKey],
      ]);
      return request<string>(url, headers, "text");
    },

    async downloadBlob(fileId, opts = {}) {
      if (auth.mode !== "private") throw new DriveError("unknown", { detail: "Original downloads are only used for private galleries." });
      ensureId(fileId);
      const url = fileUrl(fileId);
      url.searchParams.set("alt", "media");
      url.searchParams.set("supportsAllDrives", "true");
      const headers = resourceKeyHeader([
        [fileId, opts.resourceKey],
        [opts.folder?.folderId ?? "", opts.folder?.resourceKey],
      ]);
      const signal = anySignal([opts.signal, auth.sessionSignal()]);
      // Not routed through the metadata limiter: the image loader limits downloads itself.
      return withRetries(() => requestOnce(url, headers, "blob", signal, false) as Promise<Blob>, signal);
    },
  };
}
