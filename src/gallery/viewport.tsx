import { createContext, useContext } from "react";
import type { Device } from "../config/types";

/**
 * The gallery never reads `window` sizes or uses CSS media queries directly.
 * Instead it renders inside a "viewport" that is the browser window for the
 * public gallery and a simulated device frame inside the editor. This keeps
 * the editor preview pixel-identical to the published gallery.
 */
export interface GalleryViewport {
  /** Width of the gallery viewport in CSS px. */
  width: number;
  /** Device class derived from the width. */
  device: Device;
  /** CSS length equal to 1% of the viewport height ("1svh" publicly, px in previews). */
  vh: string;
  /** Pixel height of the viewport (for calculations). */
  heightPx: number;
  /** True inside the editor preview. */
  preview: boolean;
}

export const ViewportContext = createContext<GalleryViewport>({
  width: 1280,
  device: "desktop",
  vh: "1svh",
  heightPx: 800,
  preview: false,
});

export const useViewport = () => useContext(ViewportContext);
