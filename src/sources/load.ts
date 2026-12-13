import { getGoogleAuth } from "../auth/google";
import { createDriveClient, type DriveClient } from "../drive/api";
import { privateAuth } from "../drive/strategies";
import type { GallerySource } from "../drive/url";
import { loadDemoGallery } from "./demo";
import { createSiteDriveClient, loadDriveGallery } from "./drive";
import type { LoadedGallery } from "./types";

let publicClient: DriveClient | null = null;
let privateClient: DriveClient | null = null;

/** Client for the visitor's own Google account. Never uses the API key. */
export function getPrivateDriveClient(): DriveClient {
  if (!privateClient) {
    const auth = getGoogleAuth();
    privateClient = createDriveClient({
      auth: privateAuth({
        getAccessToken: () => auth.getAccessToken(),
        sessionId: () => auth.sessionId(),
        signal: () => auth.signal(),
        invalidate: () => auth.invalidate(),
      }),
    });
  }
  return privateClient;
}

/**
 * Loads any gallery source. Drive requests share one client per access mode
 * (de-duplication + rate limiting). A private gallery never falls back to
 * anonymous requests.
 */
export function loadGallery(source: GallerySource): Promise<LoadedGallery> {
  if (source.kind === "demo") return loadDemoGallery(source.demoId);
  const ref = { folderId: source.folderId, resourceKey: source.resourceKey };
  if (source.access === "private") return loadDriveGallery(ref, getPrivateDriveClient());
  publicClient ??= createSiteDriveClient();
  return loadDriveGallery(ref, publicClient);
}

export const hasDriveApiKey = () => Boolean((import.meta.env.VITE_GOOGLE_API_KEY ?? "").trim());
