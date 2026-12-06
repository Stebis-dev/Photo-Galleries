import { describe, expect, it } from "vitest";
import { buildPageUrl, driveFolderUrl, parseDriveFolderInput, parseGallerySource, resolveSiteRoot, sourceKey } from "./url";

const ID = "1AbCdEfGhIjKlMnOpQrStUvWxYz_-0123";

describe("parseDriveFolderInput", () => {
  it.each([
    [ID, { folderId: ID }],
    [`  ${ID}  `, { folderId: ID }],
    [`https://drive.google.com/drive/folders/${ID}`, { folderId: ID }],
    [`https://drive.google.com/drive/folders/${ID}?usp=sharing`, { folderId: ID }],
    [`https://drive.google.com/drive/u/1/folders/${ID}?usp=drive_link`, { folderId: ID }],
    [`https://drive.google.com/drive/mobile/folders/${ID}`, { folderId: ID }],
    [`drive.google.com/drive/folders/${ID}`, { folderId: ID }],
    [`https://drive.google.com/open?id=${ID}`, { folderId: ID }],
    [`https://drive.google.com/folderview?id=${ID}&usp=sharing`, { folderId: ID }],
    [`https://drive.google.com/embeddedfolderview?id=${ID}#grid`, { folderId: ID }],
    [
      `https://drive.google.com/drive/folders/${ID}?resourcekey=0-AbC_dEf-123&usp=sharing`,
      { folderId: ID, resourceKey: "0-AbC_dEf-123" },
    ],
  ])("parses %s", (input, expected) => {
    expect(parseDriveFolderInput(input)).toEqual(expected);
  });

  it.each([
    "",
    "   ",
    "hello world",
    "short",
    "https://example.com/drive/folders/" + ID,
    "https://drive.google.com/drive/my-drive",
    "javascript:alert(1)",
    `https://drive.google.com/drive/folders/${ID}%22onerror`,
  ])("rejects %s", (input) => {
    expect(parseDriveFolderInput(input)).toBeNull();
  });

  it("ignores malformed resource keys", () => {
    expect(parseDriveFolderInput(`https://drive.google.com/drive/folders/${ID}?resourcekey=<script>`)).toEqual({ folderId: ID });
  });
});

describe("gallery URLs", () => {
  it("reads folder, resource key and demo parameters", () => {
    expect(parseGallerySource(`?folder=${ID}`)).toEqual({ kind: "drive", folderId: ID });
    expect(parseGallerySource(`?folder=${ID}&rk=0-key`)).toEqual({ kind: "drive", folderId: ID, resourceKey: "0-key" });
    expect(parseGallerySource(`?folder=${encodeURIComponent(`https://drive.google.com/drive/folders/${ID}?resourcekey=0-x`)}`)).toEqual({
      kind: "drive",
      folderId: ID,
      resourceKey: "0-x",
    });
    expect(parseGallerySource("?demo=coastal")).toEqual({ kind: "demo", demoId: "coastal" });
    expect(parseGallerySource("?demo=../../etc")).toBeNull();
    expect(parseGallerySource("")).toBeNull();
  });

  it("builds page URLs that respect the base path", () => {
    expect(buildPageUrl("gallery", { kind: "drive", folderId: ID }, "https://me.github.io", "/photos/")).toBe(
      `https://me.github.io/photos/gallery/?folder=${ID}`,
    );
    expect(buildPageUrl("editor", { kind: "demo", demoId: "coastal" }, "http://localhost:5173", "/")).toBe(
      "http://localhost:5173/editor/?demo=coastal",
    );
    expect(buildPageUrl("gallery", { kind: "drive", folderId: ID, resourceKey: "0-k" }, "https://x.dev", "/a")).toBe(
      `https://x.dev/a/gallery/?folder=${ID}&rk=0-k`,
    );
  });

  it("builds Drive folder links and stable keys", () => {
    expect(driveFolderUrl({ folderId: ID, resourceKey: "0-k" })).toBe(`https://drive.google.com/drive/folders/${ID}?resourcekey=0-k`);
    expect(sourceKey({ kind: "drive", folderId: ID })).toBe(`drive:${ID}`);
    expect(sourceKey({ kind: "demo", demoId: "coastal" })).toBe("demo:coastal");
  });
});

describe("resolveSiteRoot", () => {
  it("uses the configured public site URL", () => {
    expect(resolveSiteRoot("https://me.github.io/photos", "http://localhost:5173", "/")).toEqual({
      origin: "https://me.github.io",
      base: "/photos/",
      configured: true,
    });
    expect(resolveSiteRoot(" https://photos.example.com/ ", "http://localhost:5173", "/")).toEqual({
      origin: "https://photos.example.com",
      base: "/",
      configured: true,
    });
  });

  it("falls back to the current location for missing or unsafe values", () => {
    const fallback = { origin: "http://localhost:5173", base: "/", configured: false };
    expect(resolveSiteRoot(undefined, "http://localhost:5173", "/")).toEqual(fallback);
    expect(resolveSiteRoot("", "http://localhost:5173", "/")).toEqual(fallback);
    expect(resolveSiteRoot("not a url", "http://localhost:5173", "/")).toEqual(fallback);
    expect(resolveSiteRoot("javascript:alert(1)", "http://localhost:5173", "/")).toEqual(fallback);
    expect(resolveSiteRoot("https://user:pw@evil.example/", "http://localhost:5173", "/")).toEqual(fallback);
    expect(resolveSiteRoot(undefined, "https://me.github.io", "/photos")).toEqual({ origin: "https://me.github.io", base: "/photos/", configured: false });
  });

  it("feeds buildPageUrl", () => {
    const root = resolveSiteRoot("https://me.github.io/photos/", "http://localhost:5173", "/");
    expect(buildPageUrl("gallery", { kind: "drive", folderId: ID }, root.origin, root.base)).toBe(`https://me.github.io/photos/gallery/?folder=${ID}`);
  });
});
