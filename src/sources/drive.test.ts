import { describe, expect, it } from "vitest";
import { serializeConfig } from "../config/io";
import { createDefaultConfig } from "../config/defaults";
import { DriveError, type DriveClient, type DriveFile } from "../drive/api";
import { driveFileToPhoto, findConfigFile, isDisplayableImage, loadDriveGallery, resizeThumbnailLink } from "./drive";
import { sortPhotos } from "./photos";

const FOLDER = "1FolderIdForTesting000";
const fakeMedia = { mediaUrl: (id: string) => `https://www.googleapis.com/drive/v3/files/${id}?alt=media&key=k` };

const file = (over: Partial<DriveFile>): DriveFile => ({ id: "f1", name: "a.jpg", mimeType: "image/jpeg", ...over });

function fakeClient(files: DriveFile[], texts: Record<string, string | Error> = {}): DriveClient {
  return {
    apiKey: "k",
    getFolder: async () => ({ id: FOLDER, name: "summer_photoshoot-2026", mimeType: "application/vnd.google-apps.folder" }),
    listFolder: async () => files,
    fetchText: async (id) => {
      const value = texts[id];
      if (value instanceof Error) throw value;
      return value ?? "";
    },
    mediaUrl: fakeMedia.mediaUrl,
  };
}

describe("Drive photo mapping", () => {
  it("filters to displayable images", () => {
    expect(isDisplayableImage(file({ mimeType: "image/png" }))).toBe(true);
    expect(isDisplayableImage(file({ mimeType: "image/heic", hasThumbnail: true }))).toBe(true);
    expect(isDisplayableImage(file({ mimeType: "image/heic" }))).toBe(false);
    expect(isDisplayableImage(file({ mimeType: "application/pdf", hasThumbnail: true }))).toBe(false);
    expect(isDisplayableImage(file({ mimeType: "video/mp4" }))).toBe(false);
  });

  it("resizes thumbnail links", () => {
    expect(resizeThumbnailLink("https://lh3.googleusercontent.com/drive-storage/abc=s220", 1600)).toBe(
      "https://lh3.googleusercontent.com/drive-storage/abc=s1600",
    );
    expect(resizeThumbnailLink("https://lh3.googleusercontent.com/x=w400-h300", 800)).toBe("https://lh3.googleusercontent.com/x=s800");
    expect(resizeThumbnailLink("https://example.com/plain", 800)).toBe("https://example.com/plain");
  });

  it("uses EXIF rotation, dimensions and a fallback chain of image URLs", () => {
    const photo = driveFileToPhoto(
      file({
        id: "img1",
        name: "DSC_0001.JPG",
        thumbnailLink: "https://lh3.googleusercontent.com/t=s220",
        webContentLink: "https://drive.google.com/uc?id=img1&export=download",
        imageMediaMetadata: { width: 6000, height: 4000, rotation: 1, time: "2024:08:16 12:34:56" },
      }),
      fakeMedia,
    );
    expect(photo).toMatchObject({ width: 4000, height: 6000, hasDimensions: true, title: "DSC_0001", takenTime: "2024-08-16T12:34:56" });
    expect(photo.sources(1280)).toEqual([
      "https://lh3.googleusercontent.com/t=s1280",
      "https://drive.google.com/thumbnail?id=img1&sz=s1280",
      "https://www.googleapis.com/drive/v3/files/img1?alt=media&key=k",
    ]);
    expect(photo.downloadUrl).toBe("https://drive.google.com/uc?id=img1&export=download");
  });

  it("uses a placeholder ratio when dimensions are unknown and never serves HEIC originals", () => {
    const photo = driveFileToPhoto(file({ id: "h", mimeType: "image/heic", hasThumbnail: true }), fakeMedia);
    expect(photo).toMatchObject({ width: 1500, height: 1000, hasDimensions: false });
    expect(photo.sources(640)).toEqual(["https://drive.google.com/thumbnail?id=h&sz=s640"]);
  });

  it("finds the newest config.json", () => {
    const found = findConfigFile([
      file({ id: "old", name: "config.json", mimeType: "application/json", modifiedTime: "2024-01-01T00:00:00Z" }),
      file({ id: "new", name: "Config.JSON", mimeType: "text/plain", modifiedTime: "2025-01-01T00:00:00Z" }),
      file({ id: "doc", name: "config.json", mimeType: "application/vnd.google-apps.document", modifiedTime: "2026-01-01T00:00:00Z" }),
    ]);
    expect(found?.id).toBe("new");
  });
});

describe("loadDriveGallery", () => {
  const images = [
    file({ id: "b", name: "IMG_10.jpg" }),
    file({ id: "a", name: "IMG_2.jpg" }),
    file({ id: "doc", name: "notes.pdf", mimeType: "application/pdf" }),
  ];

  it("falls back to defaults when there is no config.json", async () => {
    const gallery = await loadDriveGallery({ folderId: FOLDER }, fakeClient(images));
    expect(gallery.publishedConfig).toBeNull();
    expect(gallery.config.title).toBe("Summer Photoshoot 2026");
    expect(gallery.config.cover.fileId).toBe("a"); // natural sort: IMG_2 before IMG_10
    expect(gallery.photos).toHaveLength(2);
    expect(gallery.skippedFiles).toBe(1);
    expect(gallery.folderUrl).toBe(`https://drive.google.com/drive/folders/${FOLDER}`);
  });

  it("loads and validates the published config", async () => {
    const published = createDefaultConfig({ title: "Published", coverFileId: "b" });
    const files = [...images, file({ id: "cfg", name: "config.json", mimeType: "application/json" })];
    const gallery = await loadDriveGallery({ folderId: FOLDER }, fakeClient(files, { cfg: serializeConfig(published) }));
    expect(gallery.publishedConfig).toEqual(published);
    expect(gallery.config.title).toBe("Published");
    expect(gallery.skippedFiles).toBe(1);
  });

  it("keeps the gallery working when config.json is broken or unreadable", async () => {
    const files = [...images, file({ id: "cfg", name: "config.json", mimeType: "application/json" })];
    const broken = await loadDriveGallery({ folderId: FOLDER }, fakeClient(files, { cfg: "{ not json" }));
    expect(broken.publishedConfig).toBeNull();
    expect(broken.configWarnings[0]).toMatch(/not valid JSON/);
    const denied = await loadDriveGallery({ folderId: FOLDER }, fakeClient(files, { cfg: new DriveError("forbidden") }));
    expect(denied.configWarnings[0]).toMatch(/Access to this folder was denied/);
  });

  it("propagates folder errors", async () => {
    const client = fakeClient(images);
    client.getFolder = async () => {
      throw new DriveError("notFound");
    };
    await expect(loadDriveGallery({ folderId: FOLDER }, client)).rejects.toMatchObject({ kind: "notFound" });
  });
});

describe("sortPhotos", () => {
  const mk = (name: string, takenTime?: string) => ({ ...driveFileToPhoto(file({ id: name, name }), fakeMedia), takenTime });
  it("sorts names naturally and dates with undated photos last", () => {
    const photos = [mk("IMG_10.jpg", "2024-01-03"), mk("IMG_2.jpg"), mk("IMG_1.jpg", "2024-01-05")];
    expect(sortPhotos(photos, "name", "asc").map((p) => p.name)).toEqual(["IMG_1.jpg", "IMG_2.jpg", "IMG_10.jpg"]);
    expect(sortPhotos(photos, "name", "desc").map((p) => p.name)).toEqual(["IMG_10.jpg", "IMG_2.jpg", "IMG_1.jpg"]);
    expect(sortPhotos(photos, "dateTaken", "asc").map((p) => p.name)).toEqual(["IMG_10.jpg", "IMG_1.jpg", "IMG_2.jpg"]);
    expect(sortPhotos(photos, "dateTaken", "desc").map((p) => p.name)).toEqual(["IMG_1.jpg", "IMG_10.jpg", "IMG_2.jpg"]);
  });
});
