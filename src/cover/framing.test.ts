import { describe, expect, it } from "vitest";
import { createDefaultConfig } from "../config/defaults";
import {
  computeCoverLayout,
  coverScale,
  cssRenderedLayout,
  deviceForWidth,
  framingStyle,
  panFraming,
  requiredSourceEdge,
  resolveFraming,
  visibleRegion,
  zoomFraming,
} from "./framing";

const landscape = { width: 6000, height: 4000 };
const portrait = { width: 3000, height: 4500 };
const desktopFrame = { width: 1440, height: 900 };
const mobileFrame = { width: 390, height: 844 };

const covers = (frame: { width: number; height: number }, l: ReturnType<typeof computeCoverLayout>) =>
  l.left <= 1e-9 && l.top <= 1e-9 && l.left + l.width >= frame.width - 1e-9 && l.top + l.height >= frame.height - 1e-9;

describe("cover layout", () => {
  it("scales to cover the frame while preserving aspect ratio", () => {
    const l = computeCoverLayout(mobileFrame, landscape, { x: 0.5, y: 0.5, zoom: 1 });
    expect(l.height).toBeCloseTo(844);
    expect(l.width / l.height).toBeCloseTo(1.5);
    expect(l.overflowY).toBeCloseTo(0);
    expect(l.left).toBeCloseTo(-(l.width - 390) / 2);
    expect(covers(mobileFrame, l)).toBe(true);
  });

  it("never leaves empty space for any position or zoom", () => {
    for (const frame of [desktopFrame, mobileFrame, { width: 800, height: 800 }]) {
      for (const image of [landscape, portrait]) {
        for (const x of [0, 0.25, 0.5, 1]) {
          for (const zoom of [1, 1.7, 4]) {
            expect(covers(frame, computeCoverLayout(frame, image, { x, y: 1 - x, zoom }))).toBe(true);
          }
        }
      }
    }
  });

  it("clamps out-of-range framing values", () => {
    const l = computeCoverLayout(desktopFrame, landscape, { x: 5, y: -3, zoom: 0.1 });
    expect(l.scale).toBeCloseTo(coverScale(desktopFrame, landscape));
    expect(l.left).toBeCloseTo(-l.overflowX);
    expect(l.top).toBeCloseTo(0);
  });

  it("matches the CSS renderer (object-position + scale transform) exactly", () => {
    for (const frame of [desktopFrame, mobileFrame, { width: 820, height: 600 }]) {
      for (const image of [landscape, portrait]) {
        for (const framing of [
          { x: 0.5, y: 0.5, zoom: 1 },
          { x: 0.1, y: 0.9, zoom: 1.35 },
          { x: 0.75, y: 0.4, zoom: 3.2 },
        ]) {
          const math = computeCoverLayout(frame, image, framing);
          const css = cssRenderedLayout(frame, image, framing);
          expect(css.left).toBeCloseTo(math.left, 6);
          expect(css.top).toBeCloseTo(math.top, 6);
          expect(css.width).toBeCloseTo(math.width, 6);
          expect(css.height).toBeCloseTo(math.height, 6);
        }
      }
    }
  });

  it("produces CSS from normalised values", () => {
    expect(framingStyle({ x: 0.25, y: 0.5, zoom: 1.5 })).toEqual({
      objectFit: "cover",
      objectPosition: "25% 50%",
      transform: "scale(1.5)",
      transformOrigin: "25% 50%",
    });
  });
});

describe("dragging", () => {
  it("converts pixel drags into normalised positions", () => {
    const start = { x: 0.5, y: 0.5, zoom: 1, height: 100 };
    const l = computeCoverLayout(mobileFrame, landscape, start);
    // Dragging the photo 100px to the left reveals more of its right side.
    const moved = panFraming(start, -100, 0, mobileFrame, landscape);
    expect(moved.x).toBeCloseTo(0.5 + 100 / l.overflowX);
    expect(moved.y).toBe(0.5); // no vertical overflow → unchanged
    const after = computeCoverLayout(mobileFrame, landscape, moved);
    expect(after.left - l.left).toBeCloseTo(-100);
  });

  it("is constrained to the image boundaries", () => {
    const start = { x: 0.5, y: 0.5, zoom: 2, height: 100 };
    expect(panFraming(start, 100_000, 100_000, desktopFrame, landscape)).toMatchObject({ x: 0, y: 0 });
    expect(panFraming(start, -100_000, -100_000, desktopFrame, landscape)).toMatchObject({ x: 1, y: 1 });
  });
});

describe("zooming", () => {
  it("keeps the anchor point fixed when possible", () => {
    const start = { x: 0.5, y: 0.5, zoom: 1.5, height: 100 };
    const anchor = { x: 400, y: 300 };
    const before = computeCoverLayout(desktopFrame, landscape, start);
    const u = (anchor.x - before.left) / before.width;
    const v = (anchor.y - before.top) / before.height;
    const next = zoomFraming(start, 2.5, desktopFrame, landscape, anchor);
    const after = computeCoverLayout(desktopFrame, landscape, next);
    expect(next.zoom).toBe(2.5);
    expect((anchor.x - after.left) / after.width).toBeCloseTo(u, 6);
    expect((anchor.y - after.top) / after.height).toBeCloseTo(v, 6);
  });

  it("clamps zoom to [1, 4] and stays covering when zooming out", () => {
    const start = { x: 0.9, y: 0.1, zoom: 3, height: 100 };
    const out = zoomFraming(start, 0.5, desktopFrame, portrait, { x: 0, y: 0 });
    expect(out.zoom).toBe(1);
    expect(covers(desktopFrame, computeCoverLayout(desktopFrame, portrait, out))).toBe(true);
    expect(zoomFraming(start, 99, desktopFrame, portrait).zoom).toBe(4);
  });

  it("reports the visible region of the original photo", () => {
    const region = visibleRegion(mobileFrame, landscape, { x: 0.5, y: 0.5, zoom: 2 });
    expect(region.height).toBeCloseTo(0.5);
    expect(region.y).toBeCloseTo(0.25);
    expect(region.x + region.width / 2).toBeCloseTo(0.5);
  });

  it("requests enough source pixels for the zoomed frame", () => {
    expect(requiredSourceEdge(mobileFrame, landscape, 1, 1)).toBe(Math.ceil(844 * 1.5));
    expect(requiredSourceEdge(mobileFrame, landscape, 2, 2)).toBe(Math.ceil(844 * 1.5 * 4));
  });
});

describe("responsive framing", () => {
  it("maps widths to device classes", () => {
    expect(deviceForWidth(375)).toBe("mobile");
    expect(deviceForWidth(639)).toBe("mobile");
    expect(deviceForWidth(640)).toBe("tablet");
    expect(deviceForWidth(1023)).toBe("tablet");
    expect(deviceForWidth(1024)).toBe("desktop");
    expect(deviceForWidth(2560)).toBe("desktop");
  });

  it("uses independent framing per device", () => {
    const config = createDefaultConfig();
    config.cover.framing.desktop = { x: 0.5, y: 0.3, zoom: 1.2, height: 85 };
    config.cover.framing.mobile = { x: 0.75, y: 0.4, zoom: 1, height: 90 };
    expect(resolveFraming(config, deviceForWidth(1280))).toEqual({ x: 0.5, y: 0.3, zoom: 1.2, height: 85 });
    expect(resolveFraming(config, deviceForWidth(390))).toEqual({ x: 0.75, y: 0.4, zoom: 1, height: 90 });
  });

  it("shows different parts of the same photo per device", () => {
    const config = createDefaultConfig();
    config.cover.framing.desktop = { x: 0.5, y: 0.5, zoom: 1, height: 100 };
    config.cover.framing.mobile = { x: 1, y: 0.5, zoom: 1, height: 100 };
    const desktop = visibleRegion(desktopFrame, landscape, resolveFraming(config, "desktop"));
    const mobile = visibleRegion(mobileFrame, landscape, resolveFraming(config, "mobile"));
    expect(desktop.x + desktop.width / 2).toBeCloseTo(0.5);
    expect(mobile.x + mobile.width).toBeCloseTo(1);
  });

  it("falls back to desktop framing when a device entry is missing", () => {
    const config = createDefaultConfig();
    config.cover.framing.desktop = { x: 0.1, y: 0.2, zoom: 2, height: 70 };
    delete (config.cover.framing as Partial<typeof config.cover.framing>).tablet;
    expect(resolveFraming(config, "tablet")).toEqual({ x: 0.1, y: 0.2, zoom: 2, height: 70 });
  });
});
