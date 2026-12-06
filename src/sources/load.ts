import type { GallerySource } from "../drive/url";
import { loadDemoGallery } from "./demo";
import { createSiteDriveClient, loadDriveGallery } from "./drive";
import type { LoadedGallery } from "./types";
import type { DriveClient } from "../drive/api";

let sharedClient: DriveClient | null = null;

/** Loads any gallery source. Drive requests share one client (dedup + rate limiting). */
export function loadGallery(source: GallerySource): Promise<LoadedGallery> {
  if (source.kind === "demo") return loadDemoGallery(source.demoId);
  sharedClient ??= createSiteDriveClient();
  return loadDriveGallery({ folderId: source.folderId, resourceKey: source.resourceKey }, sharedClient);
}

export const hasDriveApiKey = () => Boolean((import.meta.env.VITE_GOOGLE_API_KEY ?? "").trim());
