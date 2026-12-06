/**
 * Self-hosted font registry (Fontsource). Fonts are bundled with the site, so
 * visitors never contact a third-party font CDN. Only fonts that a gallery
 * actually uses are downloaded (each is a separate lazy chunk).
 */

export interface FontOption {
  family: string;
  kind: "serif" | "sans" | "system";
  /** CSS font-family stack. */
  stack: string;
  load?: () => Promise<unknown>;
}

const serifFallback = 'Georgia, "Times New Roman", serif';
const sansFallback = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

export const FONTS: FontOption[] = [
  { family: "Cormorant Garamond", kind: "serif", stack: `"Cormorant Garamond Variable", ${serifFallback}`, load: () => import("@fontsource-variable/cormorant-garamond") },
  { family: "Playfair Display", kind: "serif", stack: `"Playfair Display Variable", ${serifFallback}`, load: () => import("@fontsource-variable/playfair-display") },
  { family: "EB Garamond", kind: "serif", stack: `"EB Garamond Variable", ${serifFallback}`, load: () => import("@fontsource-variable/eb-garamond") },
  { family: "Lora", kind: "serif", stack: `"Lora Variable", ${serifFallback}`, load: () => import("@fontsource-variable/lora") },
  { family: "Fraunces", kind: "serif", stack: `"Fraunces Variable", ${serifFallback}`, load: () => import("@fontsource-variable/fraunces") },
  { family: "Georgia", kind: "system", stack: serifFallback },
  { family: "Inter", kind: "sans", stack: `"Inter Variable", ${sansFallback}`, load: () => import("@fontsource-variable/inter") },
  { family: "DM Sans", kind: "sans", stack: `"DM Sans Variable", ${sansFallback}`, load: () => import("@fontsource-variable/dm-sans") },
  { family: "Jost", kind: "sans", stack: `"Jost Variable", ${sansFallback}`, load: () => import("@fontsource-variable/jost") },
  { family: "Manrope", kind: "sans", stack: `"Manrope Variable", ${sansFallback}`, load: () => import("@fontsource-variable/manrope") },
  { family: "Montserrat", kind: "sans", stack: `"Montserrat Variable", ${sansFallback}`, load: () => import("@fontsource-variable/montserrat") },
  { family: "System Sans", kind: "system", stack: sansFallback },
];

const byFamily = new Map(FONTS.map((f) => [f.family.toLowerCase(), f]));
const loaded = new Map<string, Promise<unknown>>();

/** CSS font-family value for a configured name. Unknown names are used as-is (already sanitised). */
export function fontStack(family: string, kind: "serif" | "sans" = "serif"): string {
  const known = byFamily.get(family.trim().toLowerCase());
  if (known) return known.stack;
  const safe = family.replace(/[^A-Za-z0-9 \-]/g, "").trim();
  const fallback = kind === "serif" ? serifFallback : sansFallback;
  return safe ? `"${safe}", ${fallback}` : fallback;
}

export function loadFont(family: string): Promise<unknown> {
  const known = byFamily.get(family.trim().toLowerCase());
  if (!known?.load) return Promise.resolve();
  let promise = loaded.get(known.family);
  if (!promise) {
    promise = known.load().catch(() => undefined);
    loaded.set(known.family, promise);
  }
  return promise;
}
