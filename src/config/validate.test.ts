import { describe, expect, it } from "vitest";
import { createDefaultConfig } from "./defaults";
import { mergeConfig, migrateConfig, normaliseColor, parseConfig, safeHttpUrl } from "./validate";

const example = {
  version: 1,
  title: "Summer Memories",
  subtitle: "August 2026",
  description: "",
  photographer: { name: "", website: "", logoUrl: "" },
  appearance: { theme: "light", backgroundColor: "#faf9f6", textColor: "#222222", headingFont: "Georgia", bodyFont: "Inter" },
  gallery: {
    layout: "masonry",
    columns: { desktop: 3, tablet: 2, mobile: 1 },
    gap: 12,
    maxWidth: 1600,
    sortBy: "name",
    sortDirection: "asc",
    showFilenames: false,
  },
  cover: {
    enabled: true,
    fileId: "GOOGLE_DRIVE_FILE_ID",
    style: "fullscreen",
    overlay: { color: "#000000", opacity: 0.25 },
    text: { position: "bottom-center", color: "#ffffff", fontSize: 56 },
    framing: {
      desktop: { x: 0.5, y: 0.3, zoom: 1.2, height: "85svh" },
      tablet: { x: 0.5, y: 0.4, zoom: 1.1, height: "70svh" },
      mobile: { x: 0.75, y: 0.4, zoom: 1, height: "90svh" },
    },
    showScrollIndicator: true,
  },
  features: { downloads: true, downloadAll: true, fullscreen: true },
};

describe("parseConfig", () => {
  it("accepts the documented example without warnings", () => {
    const { config, warnings } = parseConfig(example);
    expect(warnings).toEqual([]);
    expect(config.title).toBe("Summer Memories");
    expect(config.cover.framing.desktop).toEqual({ x: 0.5, y: 0.3, zoom: 1.2, height: 85 });
    expect(config.cover.framing.mobile).toEqual({ x: 0.75, y: 0.4, zoom: 1, height: 90 });
    expect(config.cover.text.align).toBe("center");
    expect(config.gallery.gridAspect).toBe("square");
  });

  it("returns complete defaults for an empty object", () => {
    const { config } = parseConfig({ version: 1 });
    expect(config).toEqual(createDefaultConfig());
  });

  it("round-trips a default config unchanged", () => {
    const defaults = createDefaultConfig({ title: "X", coverFileId: "abc" });
    const { config, warnings } = parseConfig(JSON.parse(JSON.stringify(defaults)));
    expect(warnings).toEqual([]);
    expect(config).toEqual(defaults);
  });

  it("replaces invalid values with defaults and reports warnings", () => {
    const { config, warnings } = parseConfig({
      version: 1,
      title: 42,
      appearance: { theme: "neon", backgroundColor: "red", headingFont: "Evil</style>" },
      gallery: { layout: "carousel", columns: { desktop: 99, mobile: "2" }, gap: -5 },
      cover: { overlay: { opacity: 3 }, text: { position: "middle" }, framing: { desktop: { x: 7, zoom: 0.2 } } },
      features: { downloads: "yes" },
    });
    const d = createDefaultConfig();
    expect(config.title).toBe(d.title);
    expect(config.appearance.theme).toBe("light");
    expect(config.appearance.backgroundColor).toBe(d.appearance.backgroundColor);
    expect(config.appearance.headingFont).toBe(d.appearance.headingFont);
    expect(config.gallery.layout).toBe("masonry");
    expect(config.gallery.columns).toEqual({ desktop: 6, tablet: 2, mobile: 2 });
    expect(config.gallery.gap).toBe(0);
    expect(config.cover.overlay.opacity).toBe(0.9);
    expect(config.cover.text.position).toBe("bottom-center");
    expect(config.cover.framing.desktop.x).toBe(1);
    expect(config.cover.framing.desktop.zoom).toBe(1);
    expect(config.features.downloads).toBe(true);
    expect(warnings.length).toBeGreaterThanOrEqual(10);
    expect(warnings.some((w) => w.startsWith("gallery.layout"))).toBe(true);
  });

  it("strips unsafe URLs", () => {
    const { config, warnings } = parseConfig({
      photographer: { website: "javascript:alert(1)", logoUrl: "data:image/svg+xml;base64,AAAA" },
    });
    expect(config.photographer.website).toBe("");
    expect(config.photographer.logoUrl).toBe("");
    expect(warnings).toHaveLength(2);
  });

  it("drops unknown keys and never carries secrets through", () => {
    const { config } = parseConfig({ apiKey: "AIza-secret", accessToken: "ya29", gallery: { layout: "grid", token: "x" } });
    const text = JSON.stringify(config);
    expect(text).not.toContain("AIza");
    expect(text).not.toContain("ya29");
    expect(text).not.toContain("token");
    expect(config.gallery.layout).toBe("grid");
  });

  it("lets tablet and mobile inherit desktop framing when missing", () => {
    const { config } = parseConfig({ cover: { framing: { desktop: { x: 0.2, y: 0.8, zoom: 1.5, height: 70 } } } });
    expect(config.cover.framing.tablet).toMatchObject({ x: 0.2, y: 0.8, zoom: 1.5 });
    expect(config.cover.framing.mobile).toMatchObject({ x: 0.2, y: 0.8, zoom: 1.5, height: 100 });
  });

  it("rejects non-objects", () => {
    expect(parseConfig(null).warnings).toHaveLength(1);
    expect(parseConfig([1, 2]).config).toEqual(createDefaultConfig());
  });

  it("aligns text with the horizontal position by default", () => {
    expect(parseConfig({ cover: { text: { position: "top-right" } } }).config.cover.text.align).toBe("right");
    expect(parseConfig({ cover: { text: { position: "top-right", align: "center" } } }).config.cover.text.align).toBe("center");
  });
});

describe("migrations", () => {
  it("upgrades legacy files without a version", () => {
    const raw = migrateConfig({ gallery: { layout: "rows", spacing: 20 } });
    expect(raw.version).toBe(1);
    expect(raw.gallery).toEqual({ layout: "justified", gap: 20 });
    expect(parseConfig({ gallery: { layout: "columns" } }).config.gallery.layout).toBe("masonry");
  });

  it("warns about files from a newer schema but still renders them", () => {
    const { config, warnings } = parseConfig({ version: 9, title: "Future" });
    expect(config.title).toBe("Future");
    expect(config.version).toBe(1);
    expect(warnings[0]).toMatch(/schema version 9/);
  });
});

describe("mergeConfig", () => {
  it("deep-merges partial settings over a base config", () => {
    const base = createDefaultConfig({ title: "Base" });
    const { config } = mergeConfig(base, { gallery: { columns: { desktop: 4 } }, cover: { text: { color: "#ABC" } } });
    expect(config.title).toBe("Base");
    expect(config.gallery.columns).toEqual({ desktop: 4, tablet: 2, mobile: 1 });
    expect(config.cover.text.color).toBe("#aabbcc");
  });

  it("ignores prototype pollution attempts", () => {
    mergeConfig(createDefaultConfig(), JSON.parse('{"__proto__": {"polluted": true}}'));
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe("helpers", () => {
  it("normalises colours", () => {
    expect(normaliseColor("#ABCDEF")).toBe("#abcdef");
    expect(normaliseColor("#fff")).toBe("#ffffff");
    expect(normaliseColor("red")).toBeNull();
    expect(normaliseColor("#12345")).toBeNull();
  });
  it("accepts only http(s) URLs", () => {
    expect(safeHttpUrl("https://example.com/a")).toBe("https://example.com/a");
    expect(safeHttpUrl("ftp://example.com")).toBeNull();
    expect(safeHttpUrl("not a url")).toBeNull();
  });
});
