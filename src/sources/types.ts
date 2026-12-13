import type { GalleryConfig } from "../config/types";
import type { GallerySource } from "../drive/url";
import type { PrivateImageLoader, PrivateImageRef } from "../images/loader";

/** A photo in a private gallery: its content is downloaded with the visitor's Google token. */
export interface PrivatePhoto {
  ref: PrivateImageRef;
  /** False when the owner disabled downloading for viewers (then it cannot be displayed). */
  canDownload: boolean;
  loader: PrivateImageLoader;
}

/** A displayable photograph, independent of where it is stored. */
export interface GalleryPhoto {
  id: string;
  /** Original filename. */
  name: string;
  /** Filename without extension, used as caption/alt text. */
  title: string;
  mimeType: string;
  /** Upright pixel dimensions (EXIF rotation applied). */
  width: number;
  height: number;
  /** False when the storage provider did not report dimensions (a 3:2 placeholder is used). */
  hasDimensions: boolean;
  createdTime?: string;
  modifiedTime?: string;
  /** Capture time as ISO string when known. */
  takenTime?: string;
  /**
   * Candidate URLs for a rendition whose longest edge is about `longestEdge`
   * pixels, ordered by preference. Consumers try them in order on load errors.
   */
  sources(longestEdge: number): string[];
  /** URL that downloads the original file, or null when downloads are unavailable. */
  downloadUrl: string | null;
  /** Set for private Drive galleries (authenticated loading, see images/loader). */
  private?: PrivatePhoto;
}

export interface PhotoCredit {
  author: string;
  url: string;
}

export interface LoadedGallery {
  source: GallerySource;
  /** Folder name (Drive) or demo title. */
  folderName: string;
  photos: GalleryPhoto[];
  /** The published config.json, or null when the folder has none. */
  publishedConfig: GalleryConfig | null;
  /** Problems found while reading config.json. */
  configWarnings: string[];
  /** Effective configuration (published config or sensible defaults). */
  config: GalleryConfig;
  /** Link that opens the folder in Google Drive (for "Download all"). */
  folderUrl: string | null;
  /** Photo credits (demo galleries). */
  credits?: PhotoCredit[];
  /** Number of non-image files that were skipped. */
  skippedFiles: number;
  /** Releases memory held for the gallery (private image blobs). */
  dispose?: () => void;
}
