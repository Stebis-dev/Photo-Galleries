import {
  CONFIG_VERSION,
  type CoverFraming,
  type CoverStyle,
  type Device,
  type GalleryConfig,
  type ThemeName,
} from "./types";

export interface ThemePreset {
  backgroundColor: string;
  textColor: string;
  label: string;
}

export const THEME_PRESETS: Record<ThemeName, ThemePreset> = {
  light: { label: "Light", backgroundColor: "#faf9f6", textColor: "#222222" },
  dark: { label: "Dark", backgroundColor: "#121212", textColor: "#ecebe7" },
  warm: { label: "Warm", backgroundColor: "#f2ebe1", textColor: "#3a2f27" },
};

/** Default cover height (percent of viewport height) per cover style and device. */
export const COVER_HEIGHT_DEFAULTS: Record<CoverStyle, Record<Device, number>> = {
  fullscreen: { desktop: 100, tablet: 100, mobile: 100 },
  banner: { desktop: 62, tablet: 55, mobile: 50 },
  framed: { desktop: 72, tablet: 60, mobile: 55 },
  split: { desktop: 86, tablet: 70, mobile: 60 },
  minimal: { desktop: 56, tablet: 48, mobile: 42 },
  none: { desktop: 0, tablet: 0, mobile: 0 },
};

export function defaultFraming(device: Device, style: CoverStyle = "fullscreen"): CoverFraming {
  return { x: 0.5, y: 0.5, zoom: 1, height: COVER_HEIGHT_DEFAULTS[style][device] || 100 };
}

export function createDefaultConfig(overrides: { title?: string; coverFileId?: string } = {}): GalleryConfig {
  return {
    version: CONFIG_VERSION,
    title: overrides.title ?? "Untitled Gallery",
    subtitle: "",
    description: "",
    photographer: { name: "", website: "", logoUrl: "" },
    appearance: {
      theme: "light",
      backgroundColor: THEME_PRESETS.light.backgroundColor,
      textColor: THEME_PRESETS.light.textColor,
      headingFont: "Cormorant Garamond",
      bodyFont: "Inter",
    },
    gallery: {
      layout: "masonry",
      columns: { desktop: 3, tablet: 2, mobile: 1 },
      gap: 12,
      maxWidth: 1600,
      sortBy: "name",
      sortDirection: "asc",
      showFilenames: false,
      gridAspect: "square",
    },
    cover: {
      enabled: true,
      fileId: overrides.coverFileId ?? "",
      style: "fullscreen",
      overlay: { color: "#000000", opacity: 0.25 },
      text: {
        position: "bottom-center",
        align: "center",
        color: "#ffffff",
        fontFamily: "",
        fontSize: 64,
        uppercase: false,
        showPhotographer: true,
      },
      framing: {
        desktop: defaultFraming("desktop"),
        tablet: defaultFraming("tablet"),
        mobile: defaultFraming("mobile"),
      },
      showScrollIndicator: true,
    },
    features: { downloads: true, downloadAll: true, fullscreen: true },
  };
}

export const DEFAULT_CONFIG: GalleryConfig = createDefaultConfig();

/** Numeric limits shared by validation and editor controls. */
export const LIMITS = {
  columns: { min: 1, max: 6 },
  gap: { min: 0, max: 64 },
  maxWidth: { min: 640, max: 3000 },
  zoom: { min: 1, max: 4 },
  height: { min: 20, max: 100 },
  fontSize: { min: 20, max: 140 },
  overlayOpacity: { min: 0, max: 0.9 },
  title: 200,
  subtitle: 200,
  description: 5000,
  name: 120,
  url: 2048,
} as const;
