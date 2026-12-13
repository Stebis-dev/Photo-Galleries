import { describe, expect, it, vi } from "vitest";
import { serializeConfig } from "../config/io";
import { createDefaultConfig } from "../config/defaults";
import { DriveError, type DriveClient, type DriveFile } from "../drive/api";
import { createConfigCache } from "./configCache";
import { driveFileToPhoto, findConfigFile, isDisplayableImage, loadDriveGallery, resizeThumbnailLink } from "./drive";
import { sortPhotos } from "./photos";

const FOLDER = "1FolderIdForTesting000";

const file = (over: Partial<DriveFile>): DriveFile => ({ id: "f1", name: "a.jpg", mimeType: "image/jpeg", ...over });

function fakeClient(files: DriveFile[], texts: Record<string, string | Error> = {}): DriveClient {
  return {
    mode: "public",
    sessionKey: () => "public",
    downloadBlob: async () => new Blob(),
    getFolder: async () => ({ id: FOLDER, name: "summer_photoshoot-2026", mimeType: "application/vnd.google-apps.folder" }),
    listFolder: async () => files,
    fetchText: async (id) => {
      const value = texts[id];
      if (value instanceof Error) throw value;
      return value ?? "";
    },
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
    );
    expect(photo).toMatchObject({ width: 4000, height: 6000, hasDimensions: true, title: "DSC_0001", takenTime: "2024-08-16T12:34:56" });
    // Never the original via the API: mass full-size downloads get the visitor's network blocked.
    expect(photo.sources(1280)).toEqual(["https://lh3.googleusercontent.com/t=s1280", "https://drive.google.com/thumbnail?id=img1&sz=s1280"]);
    expect(photo.downloadUrl).toBe("https://drive.google.com/uc?id=img1&export=download");
  });

  it("uses a placeholder ratio when dimensions are unknown and never serves HEIC originals", () => {
    const photo = driveFileToPhoto(file({ id: "h", mimeType: "image/heic", hasThumbnail: true }));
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

  describe("config.json cache", () => {
    const memory = () => {
      const map = new Map<string, string>();
      return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
    };
    const cfgFile = (modifiedTime: string) => file({ id: "cfg", name: "config.json", mimeType: "application/json", modifiedTime });
    const v1 = serializeConfig(createDefaultConfig({ title: "Version 1" }));
    const v2 = serializeConfig(createDefaultConfig({ title: "Version 2" }));

    it("downloads config.json only when Drive reports a new version", async () => {
      const cache = createConfigCache(memory());
      const client = fakeClient([...images, cfgFile("2026-12-01T10:00:00Z")], { cfg: v1 });
      const fetchText = vi.spyOn(client, "fetchText");

      expect((await loadDriveGallery({ folderId: FOLDER }, client, cache)).config.title).toBe("Version 1");
      expect((await loadDriveGallery({ folderId: FOLDER }, client, cache)).config.title).toBe("Version 1");
      expect(fetchText).toHaveBeenCalledTimes(1);

      client.listFolder = async () => [...images, cfgFile("2026-12-02T10:00:00Z")];
      client.fetchText = async () => v2;
      expect((await loadDriveGallery({ folderId: FOLDER }, client, cache)).config.title).toBe("Version 2");
    });

    it("falls back to the cached copy when the download is blocked", async () => {
      const cache = createConfigCache(memory());
      await loadDriveGallery({ folderId: FOLDER }, fakeClient([...images, cfgFile("2026-12-01T10:00:00Z")], { cfg: v1 }), cache);

      const blocked = fakeClient([...images, cfgFile("2026-12-02T10:00:00Z")], { cfg: new DriveError("networkBlocked") });
      const gallery = await loadDriveGallery({ folderId: FOLDER }, blocked, cache);
      expect(gallery.config.title).toBe("Version 1");
      expect(gallery.configWarnings[0]).toMatch(/last copy saved in this browser/);
      expect(gallery.configWarnings[0]).toMatch(/temporarily blocking/);
    });

    it("ignores corrupt cache entries", () => {
      const storage = memory();
      storage.setItem("photo-galleries:config:v1:cfg", "{oops");
      expect(createConfigCache(storage).get("cfg")).toBeNull();
      expect(createConfigCache(null).get("cfg")).toBeNull();
    });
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
  const mk = (name: string, takenTime?: string) => ({ ...driveFileToPhoto(file({ id: name, name })), takenTime });
  it("sorts names naturally and dates with undated photos last", () => {
    const photos = [mk("IMG_10.jpg", "2024-01-03"), mk("IMG_2.jpg"), mk("IMG_1.jpg", "2024-01-05")];
    expect(sortPhotos(photos, "name", "asc").map((p) => p.name)).toEqual(["IMG_1.jpg", "IMG_2.jpg", "IMG_10.jpg"]);
    expect(sortPhotos(photos, "name", "desc").map((p) => p.name)).toEqual(["IMG_10.jpg", "IMG_2.jpg", "IMG_1.jpg"]);
    expect(sortPhotos(photos, "dateTaken", "asc").map((p) => p.name)).toEqual(["IMG_10.jpg", "IMG_1.jpg", "IMG_2.jpg"]);
    expect(sortPhotos(photos, "dateTaken", "desc").map((p) => p.name)).toEqual(["IMG_1.jpg", "IMG_10.jpg", "IMG_2.jpg"]);
  });
});

describe("private galleries", () => {
  const privateClient = (files: DriveFile[], texts: Record<string, string> = {}) => {
    const calls: string[] = [];
    const client: DriveClient = {
      mode: "private",
      sessionKey: () => "private:7",
      getFolder: async () => {
        calls.push("getFolder");
        return { id: FOLDER, name: "Family", mimeType: "application/vnd.google-apps.folder" };
      },
      listFolder: async () => {
        calls.push("listFolder");
        return files;
      },
      fetchText: async (id) => {
        calls.push(`fetchText:${id}`);
        return texts[id] ?? "";
      },
      downloadBlob: vi.fn(async () => new Blob(["x"])),
    };
    return { client, calls };
  };

  it("verifies folder access before listing, and never falls back to public requests", async () => {
    const { client, calls } = privateClient([file({ id: "p1", name: "a.jpg" })]);
    client.getFolder = async () => {
      calls.push("getFolder");
      throw new DriveError("accessDenied");
    };
    await expect(loadDriveGallery({ folderId: FOLDER }, client)).rejects.toMatchObject({ kind: "accessDenied" });
    expect(calls).toEqual(["getFolder"]);
  });

  it("marks photos private, uses only documented thumbnail links and the authenticated loader", async () => {
    const { client, calls } = privateClient([
      file({ id: "p1", name: "a.jpg", thumbnailLink: "https://lh3.googleusercontent.com/t=s220", capabilities: { canDownload: true } }),
      file({ id: "p2", name: "b.jpg", capabilities: { canDownload: false } }),
    ]);
    const gallery = await loadDriveGallery({ folderId: FOLDER }, client);
    expect(calls.slice(0, 2)).toEqual(["getFolder", "listFolder"]);
    expect(gallery.source).toEqual({ kind: "drive", access: "private", folderId: FOLDER });
    const [a, b] = gallery.photos;
    expect(a.sources(800)).toEqual(["https://lh3.googleusercontent.com/t=s800"]);
    expect(b.sources(800)).toEqual([]); // no undocumented drive.google.com/thumbnail for private files
    expect(a.downloadUrl).toBeNull();
    expect(a.private).toMatchObject({ ref: { fileId: "p1" }, canDownload: true });
    expect(b.private?.canDownload).toBe(false);

    a.private!.loader.setThumbnails("fails");
    expect(a.sources(800)).toEqual([]);

    const image = await a.private!.loader.acquire(a.private!.ref);
    expect(client.downloadBlob).toHaveBeenCalledWith("p1", expect.objectContaining({ folder: { folderId: FOLDER } }));
    image.release();
    gallery.dispose?.();
  });

  it("keeps private config.json in memory only", async () => {
    const setItem = vi.fn();
    vi.stubGlobal("window", { localStorage: { getItem: () => null, setItem } });
    try {
      const published = createDefaultConfig({ title: "Private" });
      const files = [file({ id: "img", name: "a.jpg" }), file({ id: "cfg", name: "config.json", mimeType: "application/json", modifiedTime: "2026-12-01T00:00:00Z" })];
      const { client, calls } = privateClient(files, { cfg: serializeConfig(published) });
      expect((await loadDriveGallery({ folderId: FOLDER }, client)).config.title).toBe("Private");
      expect((await loadDriveGallery({ folderId: FOLDER }, client)).config.title).toBe("Private");
      expect(calls.filter((c) => c.startsWith("fetchText"))).toHaveLength(1); // cached in memory
      expect(setItem).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
