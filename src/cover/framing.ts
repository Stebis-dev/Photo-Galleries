import { createDefaultConfig, LIMITS } from "../config/defaults";
import type { CoverFraming, Device, GalleryConfig } from "../config/types";

/**
 * Cover crop mathematics.
 *
 * Model: the photo is scaled so it *covers* the frame (`object-fit: cover`),
 * then multiplied by `zoom` (≥ 1). Whatever overflows the frame is distributed
 * according to the normalised position (x, y) — exactly the semantics of CSS
 * `object-position: x% y%` combined with `transform: scale(zoom)` using the
 * same `transform-origin`. Because of this equivalence the renderer can rely on
 * pure CSS (no measurements, identical in editor and gallery) while the editor
 * uses these functions to turn pointer gestures into new (x, y, zoom) values.
 *
 * Guarantees:
 * - the aspect ratio is always preserved (uniform scale);
 * - the frame is always fully covered (scale ≥ cover scale, x/y ∈ [0, 1]);
 * - dragging can never reveal empty space (positions are clamped).
 */

export interface Size {
  width: number;
  height: number;
}

export interface CoverLayout {
  /** Uniform scale from natural image pixels to frame pixels. */
  scale: number;
  /** Rendered image size in frame pixels. */
  width: number;
  height: number;
  /** Offset of the rendered image's top-left corner relative to the frame (≤ 0). */
  left: number;
  top: number;
  /** Amount of rendered image hidden outside the frame on each axis (≥ 0). */
  overflowX: number;
  overflowY: number;
}

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const valid = (size: Size) => size.width > 0 && size.height > 0;

export function clampFraming(framing: CoverFraming): CoverFraming {
  return {
    x: clamp(Number.isFinite(framing.x) ? framing.x : 0.5, 0, 1),
    y: clamp(Number.isFinite(framing.y) ? framing.y : 0.5, 0, 1),
    zoom: clamp(Number.isFinite(framing.zoom) ? framing.zoom : 1, LIMITS.zoom.min, LIMITS.zoom.max),
    height: clamp(Number.isFinite(framing.height) ? framing.height : 100, LIMITS.height.min, LIMITS.height.max),
  };
}

/** Scale at which the image exactly covers the frame. */
export function coverScale(frame: Size, image: Size): number {
  if (!valid(frame) || !valid(image)) return 1;
  return Math.max(frame.width / image.width, frame.height / image.height);
}

export function computeCoverLayout(frame: Size, image: Size, framing: Pick<CoverFraming, "x" | "y" | "zoom">): CoverLayout {
  const { x, y, zoom } = clampFraming({ ...framing, height: 100 });
  const scale = coverScale(frame, image) * zoom;
  const width = image.width * scale;
  const height = image.height * scale;
  const overflowX = Math.max(0, width - frame.width);
  const overflowY = Math.max(0, height - frame.height);
  return { scale, width, height, overflowX, overflowY, left: -overflowX * x, top: -overflowY * y };
}

/**
 * Reference model of what the browser renders for
 * `object-fit: cover; object-position: x% y%; transform: scale(z); transform-origin: x% y%`.
 * Used in tests to prove that the CSS renderer and the math agree.
 */
export function cssRenderedLayout(frame: Size, image: Size, framing: Pick<CoverFraming, "x" | "y" | "zoom">) {
  const base = coverScale(frame, image);
  const w0 = image.width * base;
  const h0 = image.height * base;
  // object-position: offset = (frame - content) * percentage
  const left0 = (frame.width - w0) * framing.x;
  const top0 = (frame.height - h0) * framing.y;
  // transform: scale(z) about the origin point (x% , y%) of the element box.
  const ox = frame.width * framing.x;
  const oy = frame.height * framing.y;
  return {
    left: ox + (left0 - ox) * framing.zoom,
    top: oy + (top0 - oy) * framing.zoom,
    width: w0 * framing.zoom,
    height: h0 * framing.zoom,
  };
}

/** Inline style that renders a framing. Shared by the editor preview and the public gallery. */
export function framingStyle(framing: Pick<CoverFraming, "x" | "y" | "zoom">): {
  objectFit: "cover";
  objectPosition: string;
  transform: string;
  transformOrigin: string;
} {
  const f = clampFraming({ ...framing, height: 100 });
  const pos = `${round(f.x * 100, 3)}% ${round(f.y * 100, 3)}%`;
  return { objectFit: "cover", objectPosition: pos, transform: `scale(${round(f.zoom, 4)})`, transformOrigin: pos };
}

/** Moves the image by a pointer delta (in frame pixels). Positive dx drags the photo to the right. */
export function panFraming(framing: CoverFraming, dx: number, dy: number, frame: Size, image: Size): CoverFraming {
  const layout = computeCoverLayout(frame, image, framing);
  const x = layout.overflowX > 0.5 ? framing.x - dx / layout.overflowX : framing.x;
  const y = layout.overflowY > 0.5 ? framing.y - dy / layout.overflowY : framing.y;
  return clampFraming({ ...framing, x, y });
}

/**
 * Changes the zoom while keeping the image point under `anchor` (frame pixels;
 * defaults to the frame centre) fixed whenever the boundaries allow it.
 */
export function zoomFraming(
  framing: CoverFraming,
  nextZoom: number,
  frame: Size,
  image: Size,
  anchor: { x: number; y: number } = { x: frame.width / 2, y: frame.height / 2 },
): CoverFraming {
  const zoom = clamp(nextZoom, LIMITS.zoom.min, LIMITS.zoom.max);
  const before = computeCoverLayout(frame, image, framing);
  // Fraction of the rendered image under the anchor.
  const u = before.width > 0 ? (anchor.x - before.left) / before.width : 0.5;
  const v = before.height > 0 ? (anchor.y - before.top) / before.height : 0.5;
  const after = computeCoverLayout(frame, image, { ...framing, zoom });
  const x = after.overflowX > 0.5 ? (u * after.width - anchor.x) / after.overflowX : framing.x;
  const y = after.overflowY > 0.5 ? (v * after.height - anchor.y) / after.overflowY : framing.y;
  return clampFraming({ ...framing, zoom, x, y });
}

/** Normalised rectangle of the original photo that is visible in the frame. */
export function visibleRegion(frame: Size, image: Size, framing: Pick<CoverFraming, "x" | "y" | "zoom">) {
  const l = computeCoverLayout(frame, image, framing);
  return {
    x: -l.left / l.width,
    y: -l.top / l.height,
    width: frame.width / l.width,
    height: frame.height / l.height,
  };
}

/** Longest edge (in source pixels) worth requesting for a cover frame. */
export function requiredSourceEdge(frame: Size, image: Size, zoom: number, devicePixelRatio = 1): number {
  if (!valid(frame) || !valid(image)) return 1600;
  const scale = coverScale(frame, image) * clamp(zoom, 1, LIMITS.zoom.max);
  const longest = Math.max(image.width, image.height) * scale * Math.min(devicePixelRatio, 2);
  return Math.ceil(longest);
}

/* -------------------------------------------------------------------------- */
/* Responsive framing                                                          */
/* -------------------------------------------------------------------------- */

export const BREAKPOINTS = { tablet: 640, desktop: 1024 } as const;

/** Device class for a viewport (or preview frame) width in CSS pixels. */
export function deviceForWidth(width: number): Device {
  if (width >= BREAKPOINTS.desktop) return "desktop";
  if (width >= BREAKPOINTS.tablet) return "tablet";
  return "mobile";
}

/** Framing used for a device, always valid. */
export function resolveFraming(config: GalleryConfig, device: Device): CoverFraming {
  const framing = config.cover.framing[device] ?? config.cover.framing.desktop ?? createDefaultConfig().cover.framing[device];
  return clampFraming(framing);
}

export function centeredFraming(framing: CoverFraming): CoverFraming {
  return { ...framing, x: 0.5, y: 0.5 };
}

function round(value: number, digits: number) {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

/** Rounds framing values for storage (keeps config files tidy). */
export function roundFraming(framing: CoverFraming): CoverFraming {
  return { x: round(framing.x, 4), y: round(framing.y, 4), zoom: round(framing.zoom, 3), height: round(framing.height, 1) };
}
