import { createDefaultConfig } from "../config/defaults";
import { CONFIG_FILENAME, parseConfigText } from "../config/io";
import type { GalleryConfig } from "../config/types";
import { createDriveClient, DriveError, type DriveClient, type DriveFile } from "../drive/api";
import { createPrivateImageLoader, type PrivateImageLoader } from "../images/loader";
import { browserConfigCache, memoryConfigCache, type ConfigCache } from "./configCache";
import { driveFolderUrl, type DriveFolderRef } from "../drive/url";
import { normaliseTimestamp, prettifyName, sortPhotos, stripExtension } from "./photos";
import type { GalleryPhoto, LoadedGallery } from "./types";

/**
 * Loads a gallery from a publicly shared Google Drive folder.
 *
 * Image delivery strategy (see README → "How images are served"):
 * 1. `thumbnailLink` from the Drive API (documented field). It is a short-lived
 *    signed URL on lh3.googleusercontent.com; its size suffix (`=s220`) is
 *    rewritten to request a larger rendition. Fast, resized, CDN-served.
 * 2. `drive.google.com/thumbnail?id=…&sz=…` (undocumented but long-standing)
 *    as a fallback when the signed link has expired or is unavailable.
 *
 * Originals are deliberately NOT fetched through `files.get?alt=media`: a
 * gallery falling back to full-size API downloads for many photos at once
 * looks like scraping to Google, which then blocks the visitor's whole
 * network ("automated queries") — including the config.json download.
 */

const BROWSER_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "image/bmp"]);

export function isDisplayableImage(file: Pick<DriveFile, "mimeType" | "hasThumbnail" | "thumbnailLink">): boolean {
  if (!file.mimeType.startsWith("image/")) return false;
  // HEIC/TIFF/RAW etc. are only displayable through Drive-rendered thumbnails.
  return BROWSER_IMAGE_TYPES.has(file.mimeType) || Boolean(file.thumbnailLink) || file.hasThumbnail === true;
}

export function resizeThumbnailLink(link: string, longestEdge: number): string {
  if (/=s\d+[^/=]*$/.test(link)) return link.replace(/=s\d+[^/=]*$/, `=s${longestEdge}`);
  if (/=w\d+[^/=]*$/.test(link)) return link.replace(/=w\d+[^/=]*$/, `=s${longestEdge}`);
  return link;
}

export interface PrivatePhotoContext {
  loader: PrivateImageLoader;
}

/**
 * Maps a Drive file to a photo. Public photos use thumbnail URLs only.
 * Private photos use their (documented) thumbnailLink while the session's
 * probe says it displays, otherwise an authenticated download via `loader`.
 */
export function driveFileToPhoto(file: DriveFile, privateContext?: PrivatePhotoContext): GalleryPhoto {
  const meta = file.imageMediaMetadata ?? {};
  let width = meta.width ?? 0;
  let height = meta.height ?? 0;
  if ((meta.rotation ?? 0) % 2 === 1) [width, height] = [height, width];
  const hasDimensions = width > 0 && height > 0;
  const rk = file.resourceKey ? `&resourcekey=${encodeURIComponent(file.resourceKey)}` : "";

  return {
    id: file.id,
    name: file.name,
    title: stripExtension(file.name),
    mimeType: file.mimeType,
    width: hasDimensions ? width : 1500,
    height: hasDimensions ? height : 1000,
    hasDimensions,
    createdTime: file.createdTime,
    modifiedTime: file.modifiedTime,
    takenTime: normaliseTimestamp(meta.time),
    sources(longestEdge) {
      if (privateContext) {
        // No undocumented endpoints and no tokens in URLs for private files.
        if (!file.thumbnailLink || privateContext.loader.thumbnails === "fails") return [];
        return [resizeThumbnailLink(file.thumbnailLink, longestEdge)];
      }
      const urls: string[] = [];
      if (file.thumbnailLink) urls.push(resizeThumbnailLink(file.thumbnailLink, longestEdge));
      urls.push(`https://drive.google.com/thumbnail?id=${encodeURIComponent(file.id)}&sz=s${longestEdge}${rk}`);
      return urls;
    },
    downloadUrl: privateContext
      ? null // the lightbox saves the already-downloaded blob instead
      : (file.webContentLink ?? `https://drive.google.com/uc?export=download&id=${encodeURIComponent(file.id)}${rk}`),
    private: privateContext
      ? {
          ref: { fileId: file.id, resourceKey: file.resourceKey },
          canDownload: file.capabilities?.canDownload !== false,
          loader: privateContext.loader,
        }
      : undefined,
  };
}

/** Picks the most recently modified config.json in the folder. */
export function findConfigFile(files: readonly DriveFile[]): DriveFile | undefined {
  return files
    .filter((f) => f.name.trim().toLowerCase() === CONFIG_FILENAME && !f.mimeType.startsWith("application/vnd.google-apps"))
    .sort((a, b) => (b.modifiedTime ?? "").localeCompare(a.modifiedTime ?? ""))[0];
}

/**
 * Gets config.json's text, downloading it only when Drive reports a version
 * the cache does not have. If the download fails, a previously cached copy
 * is used (with a warning) rather than falling back to defaults.
 */
async function readConfigText(
  configFile: DriveFile,
  ref: DriveFolderRef,
  client: DriveClient,
  cache: ConfigCache,
  warnings: string[],
): Promise<string | null> {
  const cached = cache.get(configFile.id);
  if (cached && configFile.modifiedTime && cached.modifiedTime === configFile.modifiedTime) return cached.text;
  try {
    const text = await client.fetchText(configFile.id, { resourceKey: configFile.resourceKey, folder: ref });
    if (configFile.modifiedTime) cache.set(configFile.id, { modifiedTime: configFile.modifiedTime, text });
    return text;
  } catch (error) {
    const message = error instanceof DriveError ? error.friendlyMessage : (error as Error).message;
    if (cached) {
      warnings.push(`The latest config.json could not be downloaded, so the last copy saved in this browser is shown. ${message}`);
      return cached.text;
    }
    warnings.push(`config.json could not be read: ${message} Default settings are shown.`);
    return null;
  }
}

export async function loadDriveGallery(ref: DriveFolderRef, client: DriveClient, cache?: ConfigCache): Promise<LoadedGallery> {
  const isPrivate = client.mode === "private";
  let folder: Awaited<ReturnType<DriveClient["getFolder"]>>;
  let files: DriveFile[];
  if (isPrivate) {
    // Verify access to the folder (exists, is a folder, not trashed) before listing it.
    folder = await client.getFolder(ref);
    files = await client.listFolder(ref);
  } else {
    [folder, files] = await Promise.all([client.getFolder(ref), client.listFolder(ref)]);
  }
  const configCache = cache ?? (isPrivate ? memoryConfigCache(client.sessionKey()) : browserConfigCache());

  const loader = isPrivate
    ? createPrivateImageLoader({
        download: (image, signal) => client.downloadBlob(image.fileId, { resourceKey: image.resourceKey, folder: ref, signal }),
      })
    : null;
  const imageFiles = files.filter(isDisplayableImage);
  const photos = imageFiles.map((f) => driveFileToPhoto(f, loader ? { loader } : undefined));
  const configFile = findConfigFile(files);

  let publishedConfig: GalleryConfig | null = null;
  const configWarnings: string[] = [];
  if (configFile) {
    const text = await readConfigText(configFile, ref, client, configCache, configWarnings);
    if (text != null) {
      try {
        const parsed = parseConfigText(text);
        publishedConfig = parsed.config;
        configWarnings.push(...parsed.warnings);
      } catch (error) {
        configWarnings.push(`config.json could not be read: ${(error as Error).message} Default settings are shown.`);
      }
    }
  }

  const defaults = createDefaultConfig({
    title: prettifyName(folder.name),
    coverFileId: sortPhotos(photos, "name", "asc")[0]?.id,
  });

  return {
    source: { kind: "drive", access: client.mode, ...ref },
    folderName: folder.name,
    photos,
    publishedConfig,
    configWarnings,
    config: publishedConfig ?? defaults,
    folderUrl: driveFolderUrl(ref),
    skippedFiles: files.length - imageFiles.length - (configFile ? 1 : 0),
    dispose: loader ? () => loader.dispose() : undefined,
  };
}

export function createSiteDriveClient(): DriveClient {
  return createDriveClient({ apiKey: (import.meta.env.VITE_GOOGLE_API_KEY ?? "").trim() });
}
