/**
 * Google Drive folder link parsing and gallery URL helpers.
 */

export interface DriveFolderRef {
  folderId: string;
  /** Resource key for files shared before Google's 2021 link-sharing security update. */
  resourceKey?: string;
}

/**
 * How a Drive gallery is read. This selects the authentication strategy only;
 * it never changes the folder's actual sharing settings in Google Drive.
 * - public: anonymous requests with the site's API key ("Anyone with the link" folders);
 * - private: requests with the visitor's own Google account (OAuth).
 */
export type GalleryAccess = "public" | "private";

export type DriveGallerySource = { kind: "drive"; access: GalleryAccess } & DriveFolderRef;
export type GallerySource = DriveGallerySource | { kind: "demo"; demoId: string };

/** `?access=private` selects private mode; anything else (or nothing) is public. */
export function parseAccess(value: string | null | undefined): GalleryAccess {
  return value?.trim().toLowerCase() === "private" ? "private" : "public";
}

const ID_PATTERN = /^[A-Za-z0-9_-]{10,100}$/;
const RESOURCE_KEY_PATTERN = /^[A-Za-z0-9_-]{1,100}$/;

export function isValidDriveId(value: string): boolean {
  return ID_PATTERN.test(value);
}

/**
 * Accepts a bare folder ID or any common Google Drive folder URL:
 * - https://drive.google.com/drive/folders/ID?usp=sharing
 * - https://drive.google.com/drive/u/1/folders/ID?resourcekey=0-abc
 * - https://drive.google.com/drive/mobile/folders/ID
 * - https://drive.google.com/open?id=ID
 * - https://drive.google.com/folderview?id=ID
 * - https://drive.google.com/embeddedfolderview?id=ID#grid
 */
export function parseDriveFolderInput(input: string | null | undefined): DriveFolderRef | null {
  if (!input) return null;
  const value = input.trim();
  if (value === "") return null;

  if (isValidDriveId(value)) return { folderId: value };

  let url: URL;
  try {
    url = new URL(/^[a-z]+:\/\//i.test(value) ? value : `https://${value}`);
  } catch {
    return null;
  }
  if (!/(^|\.)google\.com$/i.test(url.hostname)) return null;

  const rawKey = url.searchParams.get("resourcekey") ?? url.searchParams.get("resourceKey") ?? undefined;
  const resourceKey = rawKey && RESOURCE_KEY_PATTERN.test(rawKey) ? rawKey : undefined;

  const pathMatch = /\/folders\/([A-Za-z0-9_-]+)\/?$/.exec(url.pathname);
  const candidate = pathMatch?.[1] ?? url.searchParams.get("id") ?? undefined;
  if (!candidate || !isValidDriveId(candidate)) return null;
  return resourceKey ? { folderId: candidate, resourceKey } : { folderId: candidate };
}

export function driveFolderUrl(ref: DriveFolderRef): string {
  const url = new URL(`https://drive.google.com/drive/folders/${encodeURIComponent(ref.folderId)}`);
  if (ref.resourceKey) url.searchParams.set("resourcekey", ref.resourceKey);
  return url.toString();
}

/** Reads `?folder=…&rk=…&access=…` or `?demo=…` from a page URL. */
export function parseGallerySource(search: string | URLSearchParams): GallerySource | null {
  const params = typeof search === "string" ? new URLSearchParams(search) : search;
  const demo = params.get("demo");
  if (demo && /^[a-z0-9-]{1,40}$/.test(demo)) return { kind: "demo", demoId: demo };
  const folder = params.get("folder");
  const ref = parseDriveFolderInput(folder);
  if (!ref) return null;
  const rk = params.get("rk") ?? params.get("resourcekey");
  const resourceKey = ref.resourceKey ?? (rk && RESOURCE_KEY_PATTERN.test(rk) ? rk : undefined);
  const access = parseAccess(params.get("access"));
  return resourceKey ? { kind: "drive", access, folderId: ref.folderId, resourceKey } : { kind: "drive", access, folderId: ref.folderId };
}

export function sourceToParams(source: GallerySource): URLSearchParams {
  const params = new URLSearchParams();
  if (source.kind === "demo") {
    params.set("demo", source.demoId);
  } else {
    params.set("folder", source.folderId);
    if (source.resourceKey) params.set("rk", source.resourceKey);
    // Public stays implicit so existing links keep their exact form.
    if (source.access === "private") params.set("access", "private");
  }
  return params;
}

/**
 * Stable key of the gallery's folder, used for editor drafts. The access mode
 * is deliberately not part of it: switching a gallery between public and
 * private keeps the same design.
 */
export function sourceKey(source: GallerySource): string {
  return source.kind === "demo" ? `demo:${source.demoId}` : `drive:${source.folderId}`;
}

/** Key that also distinguishes the access mode (loading, caches). */
export function loadKey(source: GallerySource): string {
  return source.kind === "drive" && source.access === "private" ? `${sourceKey(source)}:private` : sourceKey(source);
}

/**
 * Absolute URL of a page of this site (`gallery/` or `editor/`).
 * `base` is Vite's BASE_URL (e.g. "/" or "/my-repo/"); `origin` the page origin.
 */
export function buildPageUrl(page: "gallery" | "editor", source: GallerySource | null, origin: string, base: string): string {
  const normalisedBase = base.endsWith("/") ? base : `${base}/`;
  const url = new URL(`${normalisedBase}${page}/`, origin);
  if (source) url.search = sourceToParams(source).toString();
  return url.toString();
}

export interface SiteRoot {
  /** e.g. "https://me.github.io" */
  origin: string;
  /** e.g. "/photos/" (always ends with a slash) */
  base: string;
  /** True when the root came from an explicit public site URL. */
  configured: boolean;
}

/**
 * Where shareable gallery links should point. When the editor runs locally,
 * `siteUrl` (VITE_SITE_URL, the deployed site's address) makes copied links
 * point at the public site instead of localhost. Invalid or non-http(s)
 * values are ignored and the current origin + base is used.
 */
export function resolveSiteRoot(siteUrl: string | undefined, origin: string, base: string): SiteRoot {
  const trimmed = siteUrl?.trim();
  if (trimmed) {
    try {
      const url = new URL(trimmed);
      if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password) {
        const path = url.pathname.endsWith("/") ? url.pathname : `${url.pathname}/`;
        return { origin: url.origin, base: path, configured: true };
      }
    } catch {
      // fall through to the current location
    }
  }
  return { origin, base: base.endsWith("/") ? base : `${base}/`, configured: false };
}
