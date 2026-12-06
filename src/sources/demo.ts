import { getDemoGallery, type Aspect, type DemoPhotoSpec } from "../demo/data";
import { DriveError } from "../drive/api";
import { stripExtension } from "./photos";
import type { GalleryPhoto, LoadedGallery } from "./types";

/** Loads a bundled demo gallery (no network calls except for the images). */

const ASPECTS: Record<Aspect, [number, number]> = {
  "3:2": [3, 2],
  "2:3": [2, 3],
  "4:5": [4, 5],
  "5:4": [5, 4],
  "4:3": [4, 3],
  "3:4": [3, 4],
  "1:1": [1, 1],
  "16:9": [16, 9],
};

const FULL_EDGE = 2400;

function dims(aspect: Aspect, longestEdge: number): [number, number] {
  const [a, b] = ASPECTS[aspect];
  return a >= b ? [longestEdge, Math.round((longestEdge * b) / a)] : [Math.round((longestEdge * a) / b), longestEdge];
}

export function demoPhotoId(galleryId: string, spec: Pick<DemoPhotoSpec, "picsumId">): string {
  return `demo-${galleryId}-${spec.picsumId}`;
}

export function demoSpecToPhoto(galleryId: string, spec: DemoPhotoSpec, index: number, baseDate: string): GalleryPhoto {
  const [width, height] = dims(spec.aspect, FULL_EDGE);
  const taken = new Date(Date.parse(baseDate) + index * 47 * 60 * 1000).toISOString();
  const url = (edge: number, ext: "webp" | "jpg") => {
    const [w, h] = dims(spec.aspect, Math.min(edge, FULL_EDGE));
    return `https://picsum.photos/id/${spec.picsumId}/${w}/${h}.${ext}`;
  };
  return {
    id: demoPhotoId(galleryId, spec),
    name: spec.name,
    title: stripExtension(spec.name),
    mimeType: "image/jpeg",
    width,
    height,
    hasDimensions: true,
    createdTime: taken,
    modifiedTime: taken,
    takenTime: taken,
    sources: (edge) => [url(edge, "webp"), url(edge, "jpg")],
    downloadUrl: url(FULL_EDGE, "jpg"),
  };
}

export async function loadDemoGallery(demoId: string): Promise<LoadedGallery> {
  const spec = getDemoGallery(demoId);
  if (!spec) throw new DriveError("notFound", { detail: `unknown demo "${demoId}"` });
  const photos = spec.photos.map((photo, index) => demoSpecToPhoto(spec.id, photo, index, spec.date));
  const seen = new Set<string>();
  const credits = spec.photos
    .filter((photo) => (seen.has(photo.author) ? false : (seen.add(photo.author), true)))
    .map((photo) => ({ author: photo.author, url: photo.url }));
  return {
    source: { kind: "demo", demoId },
    folderName: spec.title,
    photos,
    publishedConfig: spec.config,
    configWarnings: [],
    config: spec.config,
    folderUrl: null,
    credits,
    skippedFiles: 0,
  };
}
