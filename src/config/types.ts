/**
 * Gallery configuration schema (version 1).
 *
 * A `config.json` file with this shape lives inside each Google Drive gallery
 * folder. Every field is optional on disk: missing or invalid values are
 * replaced with defaults by `parseConfig()`. The schema never contains
 * credentials, tokens or API keys.
 */

export const CONFIG_VERSION = 1 as const;

export type Device = "desktop" | "tablet" | "mobile";
export const DEVICES: readonly Device[] = ["desktop", "tablet", "mobile"];

export type ThemeName = "light" | "dark" | "warm";
export const THEMES: readonly ThemeName[] = ["light", "dark", "warm"];

export type LayoutName = "masonry" | "grid" | "justified" | "editorial" | "single" | "cinematic";
export const LAYOUTS: readonly LayoutName[] = [
  "masonry",
  "grid",
  "justified",
  "editorial",
  "single",
  "cinematic",
];

export type SortBy = "name" | "dateTaken" | "created" | "modified";
export const SORT_FIELDS: readonly SortBy[] = ["name", "dateTaken", "created", "modified"];

export type SortDirection = "asc" | "desc";
export const SORT_DIRECTIONS: readonly SortDirection[] = ["asc", "desc"];

export type GridAspect = "square" | "portrait" | "landscape";
export const GRID_ASPECTS: readonly GridAspect[] = ["square", "portrait", "landscape"];

export type CoverStyle = "fullscreen" | "banner" | "framed" | "split" | "minimal" | "none";
export const COVER_STYLES: readonly CoverStyle[] = [
  "fullscreen",
  "banner",
  "framed",
  "split",
  "minimal",
  "none",
];

export type VerticalPosition = "top" | "center" | "bottom";
export type HorizontalPosition = "left" | "center" | "right";
export type TextPosition = `${VerticalPosition}-${HorizontalPosition}`;
export const TEXT_POSITIONS: readonly TextPosition[] = [
  "top-left",
  "top-center",
  "top-right",
  "center-left",
  "center-center",
  "center-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
];

export type TextAlign = "left" | "center" | "right";
export const TEXT_ALIGNS: readonly TextAlign[] = ["left", "center", "right"];

/**
 * Non-destructive framing of the cover image for one device class.
 *
 * - `x`, `y`: normalised position in [0, 1] of the visible window inside the
 *   overflowing (scaled) image, identical to CSS `object-position` percentages.
 *   0 = left/top edge of the photo aligned with the frame, 1 = right/bottom.
 * - `zoom`: multiplier ≥ 1 applied on top of the "cover" scale, so the frame
 *   is always completely filled.
 * - `height`: frame height in percent of the (small) viewport height.
 */
export interface CoverFraming {
  x: number;
  y: number;
  zoom: number;
  height: number;
}

export interface GalleryConfig {
  version: typeof CONFIG_VERSION;
  title: string;
  subtitle: string;
  description: string;
  photographer: {
    name: string;
    website: string;
    logoUrl: string;
  };
  appearance: {
    theme: ThemeName;
    backgroundColor: string;
    textColor: string;
    headingFont: string;
    bodyFont: string;
  };
  gallery: {
    layout: LayoutName;
    columns: Record<Device, number>;
    gap: number;
    maxWidth: number;
    sortBy: SortBy;
    sortDirection: SortDirection;
    showFilenames: boolean;
    gridAspect: GridAspect;
  };
  cover: {
    enabled: boolean;
    fileId: string;
    style: CoverStyle;
    overlay: {
      color: string;
      opacity: number;
    };
    text: {
      position: TextPosition;
      align: TextAlign;
      color: string;
      fontFamily: string;
      fontSize: number;
      uppercase: boolean;
      showPhotographer: boolean;
    };
    framing: Record<Device, CoverFraming>;
    showScrollIndicator: boolean;
  };
  features: {
    downloads: boolean;
    downloadAll: boolean;
    fullscreen: boolean;
  };
}

/** Deep partial helper used for config patches and partial input. */
export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K];
};
