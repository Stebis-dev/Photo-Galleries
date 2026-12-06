import type { Device } from "../../config/types";

/**
 * Pure layout planners for the masonry, editorial and cinematic layouts.
 * They only look at aspect ratios (width / height), so they are easy to test.
 */

export type EditorialBlock =
  | { kind: "full"; items: number[] }
  | { kind: "row"; items: number[] }
  | { kind: "offset"; items: number[]; side: "left" | "right" };

const PATTERN = ["full", "pair", "offset-right", "trio", "offset-left", "pair"] as const;
const isPortrait = (ratio: number) => ratio < 0.95;

export function planEditorial(ratios: readonly number[], device: Device): EditorialBlock[] {
  const blocks: EditorialBlock[] = [];
  let i = 0;
  let step = 0;
  while (i < ratios.length) {
    const remaining = ratios.length - i;
    let kind: (typeof PATTERN)[number] = PATTERN[step % PATTERN.length];
    step += 1;

    // Two portraits in a row read better side by side than one huge portrait.
    if (kind === "full" && isPortrait(ratios[i]) && remaining >= 2 && isPortrait(ratios[i + 1])) kind = "pair";
    if (kind === "trio" && (remaining < 3 || device === "mobile")) kind = "pair";
    if (kind === "pair" && remaining < 2) kind = "full";
    // A landscape squeezed next to a portrait on a phone is too small; show it alone.
    if (kind === "pair" && device === "mobile" && !(isPortrait(ratios[i]) && isPortrait(ratios[i + 1]))) kind = "full";

    if (kind === "full") {
      blocks.push({ kind: "full", items: [i] });
      i += 1;
    } else if (kind === "pair") {
      blocks.push({ kind: "row", items: [i, i + 1] });
      i += 2;
    } else if (kind === "trio") {
      blocks.push({ kind: "row", items: [i, i + 1, i + 2] });
      i += 3;
    } else {
      blocks.push({ kind: "offset", items: [i], side: kind === "offset-left" ? "left" : "right" });
      i += 1;
    }
  }
  return blocks;
}

/** Groups photos into cinematic bands: landscapes alone, portraits side by side. */
export function planCinematic(ratios: readonly number[], device: Device): number[][] {
  const maxGroup = device === "mobile" ? 2 : 3;
  const bands: number[][] = [];
  let group: number[] = [];
  const flush = () => {
    if (group.length) bands.push(group);
    group = [];
  };
  ratios.forEach((ratio, index) => {
    if (ratio >= 1.2) {
      flush();
      bands.push([index]);
    } else {
      group.push(index);
      if (group.length === maxGroup) flush();
    }
  });
  flush();
  return bands;
}

export const CINEMATIC_RATIO: Record<Device, number> = { desktop: 2.2, tablet: 1.9, mobile: 1.5 };

/**
 * Masonry columns that keep the gallery's sort order readable left to right:
 * photo i goes to column i % columns, so every "row" across the columns
 * holds consecutive photos (1 2 3 / 4 5 6 …).
 *
 * The usual "shortest column first" masonry balances column heights but
 * scrambles the order and reshuffles whenever a photo's real size arrives,
 * which makes a carefully sorted gallery look random. Here, uneven column
 * ends are the price for a stable, predictable order.
 */
export function planMasonryColumns(count: number, columns: number): number[][] {
  const n = Math.max(1, Math.min(Math.floor(columns) || 1, Math.max(count, 1)));
  const result: number[][] = Array.from({ length: n }, () => []);
  for (let i = 0; i < count; i += 1) result[i % n].push(i);
  return result;
}
