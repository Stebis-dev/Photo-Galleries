import { createDefaultConfig, LIMITS } from "./defaults";
import {
  CONFIG_VERSION,
  COVER_STYLES,
  GRID_ASPECTS,
  LAYOUTS,
  SORT_DIRECTIONS,
  SORT_FIELDS,
  TEXT_ALIGNS,
  TEXT_POSITIONS,
  THEMES,
  type CoverFraming,
  type Device,
  type GalleryConfig,
} from "./types";

/**
 * Configuration validation, default merging and schema migrations.
 *
 * `parseConfig()` accepts anything (usually the result of `JSON.parse`) and
 * always returns a complete, valid `GalleryConfig`. Unknown keys are dropped,
 * invalid values fall back to defaults and every correction is reported as a
 * human readable warning, so a slightly broken `config.json` never breaks a
 * published gallery.
 */

export interface ParseResult {
  config: GalleryConfig;
  warnings: string[];
}

type Raw = Record<string, unknown>;

const isRecord = (value: unknown): value is Raw =>
  typeof value === "object" && value !== null && !Array.isArray(value);

class Reader {
  readonly warnings: string[] = [];

  private warn(path: string, message: string) {
    this.warnings.push(`${path}: ${message}`);
  }

  obj(value: unknown, path: string): Raw {
    if (value === undefined) return {};
    if (isRecord(value)) return value;
    this.warn(path, "expected an object, using defaults");
    return {};
  }

  str(value: unknown, fallback: string, path: string, maxLength: number): string {
    if (value === undefined) return fallback;
    if (typeof value !== "string") {
      this.warn(path, "expected text, using default");
      return fallback;
    }
    if (value.length > maxLength) {
      this.warn(path, `longer than ${maxLength} characters, truncated`);
      return value.slice(0, maxLength);
    }
    return value;
  }

  num(value: unknown, fallback: number, path: string, min: number, max: number, integer = false): number {
    if (value === undefined) return fallback;
    const parsed = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
    if (typeof parsed !== "number" || !Number.isFinite(parsed)) {
      this.warn(path, "expected a number, using default");
      return fallback;
    }
    let result = integer ? Math.round(parsed) : parsed;
    if (result < min || result > max) {
      this.warn(path, `out of range (${min}–${max}), clamped`);
      result = Math.min(max, Math.max(min, result));
    }
    return result;
  }

  bool(value: unknown, fallback: boolean, path: string): boolean {
    if (value === undefined) return fallback;
    if (typeof value === "boolean") return value;
    if (value === "true" || value === "false") return value === "true";
    this.warn(path, "expected true or false, using default");
    return fallback;
  }

  oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T, path: string): T {
    if (value === undefined) return fallback;
    if (typeof value === "string" && (allowed as readonly string[]).includes(value)) return value as T;
    this.warn(path, `must be one of ${allowed.join(", ")}, using "${fallback}"`);
    return fallback;
  }

  color(value: unknown, fallback: string, path: string): string {
    if (value === undefined) return fallback;
    const normalised = normaliseColor(value);
    if (normalised) return normalised;
    this.warn(path, "expected a hex colour such as #faf9f6, using default");
    return fallback;
  }

  url(value: unknown, path: string): string {
    if (value === undefined || value === "") return "";
    if (typeof value === "string") {
      const safe = safeHttpUrl(value);
      if (safe !== null) return safe;
    }
    this.warn(path, "only http(s) links are allowed, removed");
    return "";
  }

  font(value: unknown, fallback: string, path: string, allowEmpty = false): string {
    if (value === undefined) return fallback;
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed === "" && allowEmpty) return "";
      if (/^[A-Za-z0-9 \-]{1,60}$/.test(trimmed)) return trimmed;
    }
    this.warn(path, "font names may only contain letters, digits, spaces and hyphens");
    return fallback;
  }

  fileId(value: unknown, path: string): string {
    if (value === undefined || value === null || value === "") return "";
    if (typeof value === "string" && /^[A-Za-z0-9_\-:.]{1,200}$/.test(value)) return value;
    this.warn(path, "invalid file ID, removed");
    return "";
  }

  /** Accepts numbers and CSS-like strings such as "85svh", "85vh", "85dvh" or "85%". */
  height(value: unknown, fallback: number, path: string): number {
    if (typeof value === "string") {
      const match = /^\s*(\d+(?:\.\d+)?)\s*(svh|lvh|dvh|vh|%)?\s*$/i.exec(value);
      if (match) return this.num(Number(match[1]), fallback, path, LIMITS.height.min, LIMITS.height.max);
      this.warn(path, 'expected a percentage of the viewport height such as 85 or "85svh"');
      return fallback;
    }
    return this.num(value, fallback, path, LIMITS.height.min, LIMITS.height.max);
  }
}

export function normaliseColor(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(v)) return v;
  if (/^#[0-9a-f]{3}$/.test(v)) return `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`;
  return null;
}

/** Returns a normalised http(s) URL or null for anything else (javascript:, data:, …). */
export function safeHttpUrl(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > LIMITS.url) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/* Migrations                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * Each migration upgrades a raw config from version `n` to `n + 1`.
 * Version 0 is any legacy/hand-written file without a `version` field that
 * uses older names. Add new entries here when the schema changes.
 */
const MIGRATIONS: Record<number, (raw: Raw) => Raw> = {
  0: (raw) => {
    const next: Raw = { ...raw };
    const gallery = isRecord(raw.gallery) ? { ...raw.gallery } : undefined;
    if (gallery) {
      const renamed: Record<string, string> = { rows: "justified", columns: "masonry", "single-column": "single" };
      if (typeof gallery.layout === "string" && renamed[gallery.layout]) gallery.layout = renamed[gallery.layout];
      if (gallery.spacing !== undefined && gallery.gap === undefined) gallery.gap = gallery.spacing;
      delete gallery.spacing;
      next.gallery = gallery;
    }
    next.version = 1;
    return next;
  },
};

export function migrateConfig(input: Raw, warnings: string[] = []): Raw {
  let raw = input;
  let version = typeof raw.version === "number" && Number.isInteger(raw.version) ? raw.version : 0;
  if (raw.version === undefined) {
    // Files without a version are treated as legacy and upgraded.
    version = 0;
  } else if (typeof raw.version !== "number") {
    warnings.push("version: expected a number, assuming legacy format");
  }
  if (version > CONFIG_VERSION) {
    warnings.push(
      `version: this file was created for schema version ${version}; this app understands version ${CONFIG_VERSION}. Unknown settings are ignored.`,
    );
    return raw;
  }
  while (version < CONFIG_VERSION) {
    const migrate = MIGRATIONS[version];
    raw = migrate ? migrate(raw) : { ...raw, version: version + 1 };
    version += 1;
  }
  return raw;
}

/* -------------------------------------------------------------------------- */
/* Parsing                                                                     */
/* -------------------------------------------------------------------------- */

export function parseConfig(input: unknown): ParseResult {
  const defaults = createDefaultConfig();
  const r = new Reader();
  if (!isRecord(input)) {
    return { config: defaults, warnings: ["The configuration must be a JSON object. Defaults were used."] };
  }
  const migrationWarnings: string[] = [];
  const raw = migrateConfig(input, migrationWarnings);
  r.warnings.push(...migrationWarnings);

  const photographer = r.obj(raw.photographer, "photographer");
  const appearance = r.obj(raw.appearance, "appearance");
  const gallery = r.obj(raw.gallery, "gallery");
  const columns = r.obj(gallery.columns, "gallery.columns");
  const cover = r.obj(raw.cover, "cover");
  const overlay = r.obj(cover.overlay, "cover.overlay");
  const text = r.obj(cover.text, "cover.text");
  const framing = r.obj(cover.framing, "cover.framing");
  const features = r.obj(raw.features, "features");
  const d = defaults;

  const style = r.oneOf(cover.style, COVER_STYLES, d.cover.style, "cover.style");
  const position = r.oneOf(text.position, TEXT_POSITIONS, d.cover.text.position, "cover.text.position");
  const defaultAlign = position.endsWith("left") ? "left" : position.endsWith("right") ? "right" : "center";

  const readFraming = (device: Device, fallback: CoverFraming | null): CoverFraming => {
    const path = `cover.framing.${device}`;
    const base = fallback ?? d.cover.framing[device];
    if (framing[device] === undefined) {
      // Missing device framing inherits position/zoom from desktop but keeps its own height.
      return { ...base, height: d.cover.framing[device].height };
    }
    const f = r.obj(framing[device], path);
    return {
      x: r.num(f.x, base.x, `${path}.x`, 0, 1),
      y: r.num(f.y, base.y, `${path}.y`, 0, 1),
      zoom: r.num(f.zoom, base.zoom, `${path}.zoom`, LIMITS.zoom.min, LIMITS.zoom.max),
      height: r.height(f.height, d.cover.framing[device].height, `${path}.height`),
    };
  };
  const desktopFraming = readFraming("desktop", null);

  const config: GalleryConfig = {
    version: CONFIG_VERSION,
    title: r.str(raw.title, d.title, "title", LIMITS.title),
    subtitle: r.str(raw.subtitle, d.subtitle, "subtitle", LIMITS.subtitle),
    description: r.str(raw.description, d.description, "description", LIMITS.description),
    photographer: {
      name: r.str(photographer.name, "", "photographer.name", LIMITS.name),
      website: r.url(photographer.website, "photographer.website"),
      logoUrl: r.url(photographer.logoUrl, "photographer.logoUrl"),
    },
    appearance: {
      theme: r.oneOf(appearance.theme, THEMES, d.appearance.theme, "appearance.theme"),
      backgroundColor: r.color(appearance.backgroundColor, d.appearance.backgroundColor, "appearance.backgroundColor"),
      textColor: r.color(appearance.textColor, d.appearance.textColor, "appearance.textColor"),
      headingFont: r.font(appearance.headingFont, d.appearance.headingFont, "appearance.headingFont"),
      bodyFont: r.font(appearance.bodyFont, d.appearance.bodyFont, "appearance.bodyFont"),
    },
    gallery: {
      layout: r.oneOf(gallery.layout, LAYOUTS, d.gallery.layout, "gallery.layout"),
      columns: {
        desktop: r.num(columns.desktop, d.gallery.columns.desktop, "gallery.columns.desktop", LIMITS.columns.min, LIMITS.columns.max, true),
        tablet: r.num(columns.tablet, d.gallery.columns.tablet, "gallery.columns.tablet", LIMITS.columns.min, LIMITS.columns.max, true),
        mobile: r.num(columns.mobile, d.gallery.columns.mobile, "gallery.columns.mobile", LIMITS.columns.min, LIMITS.columns.max, true),
      },
      gap: r.num(gallery.gap, d.gallery.gap, "gallery.gap", LIMITS.gap.min, LIMITS.gap.max, true),
      maxWidth: r.num(gallery.maxWidth, d.gallery.maxWidth, "gallery.maxWidth", LIMITS.maxWidth.min, LIMITS.maxWidth.max, true),
      sortBy: r.oneOf(gallery.sortBy, SORT_FIELDS, d.gallery.sortBy, "gallery.sortBy"),
      sortDirection: r.oneOf(gallery.sortDirection, SORT_DIRECTIONS, d.gallery.sortDirection, "gallery.sortDirection"),
      showFilenames: r.bool(gallery.showFilenames, d.gallery.showFilenames, "gallery.showFilenames"),
      gridAspect: r.oneOf(gallery.gridAspect, GRID_ASPECTS, d.gallery.gridAspect, "gallery.gridAspect"),
    },
    cover: {
      enabled: r.bool(cover.enabled, d.cover.enabled, "cover.enabled"),
      fileId: r.fileId(cover.fileId, "cover.fileId"),
      style,
      overlay: {
        color: r.color(overlay.color, d.cover.overlay.color, "cover.overlay.color"),
        opacity: r.num(overlay.opacity, d.cover.overlay.opacity, "cover.overlay.opacity", LIMITS.overlayOpacity.min, LIMITS.overlayOpacity.max),
      },
      text: {
        position,
        align: r.oneOf(text.align, TEXT_ALIGNS, defaultAlign, "cover.text.align"),
        color: r.color(text.color, d.cover.text.color, "cover.text.color"),
        fontFamily: r.font(text.fontFamily, d.cover.text.fontFamily, "cover.text.fontFamily", true),
        fontSize: r.num(text.fontSize, d.cover.text.fontSize, "cover.text.fontSize", LIMITS.fontSize.min, LIMITS.fontSize.max),
        uppercase: r.bool(text.uppercase, d.cover.text.uppercase, "cover.text.uppercase"),
        showPhotographer: r.bool(text.showPhotographer, d.cover.text.showPhotographer, "cover.text.showPhotographer"),
      },
      framing: {
        desktop: desktopFraming,
        tablet: readFraming("tablet", desktopFraming),
        mobile: readFraming("mobile", desktopFraming),
      },
      showScrollIndicator: r.bool(cover.showScrollIndicator, d.cover.showScrollIndicator, "cover.showScrollIndicator"),
    },
    features: {
      downloads: r.bool(features.downloads, d.features.downloads, "features.downloads"),
      downloadAll: r.bool(features.downloadAll, d.features.downloadAll, "features.downloadAll"),
      fullscreen: r.bool(features.fullscreen, d.features.fullscreen, "features.fullscreen"),
    },
  };

  return { config, warnings: r.warnings };
}

/** Deep-merges a partial object into a complete config and re-validates the result. */
export function mergeConfig(base: GalleryConfig, patch: unknown): ParseResult {
  return parseConfig(deepMerge(base, patch));
}

export function deepMerge(base: unknown, patch: unknown): unknown {
  if (!isRecord(base) || !isRecord(patch)) return patch === undefined ? base : patch;
  const out: Raw = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
    out[key] = deepMerge(base[key], value);
  }
  return out;
}
