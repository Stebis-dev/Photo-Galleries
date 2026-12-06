import type { Device, GalleryConfig } from "../../config/types";
import type { GalleryPhoto } from "../../sources/types";

export interface LayoutProps {
  photos: GalleryPhoto[];
  config: GalleryConfig;
  device: Device;
  /** Content width in CSS px. */
  width: number;
  dpr: number;
  /** Opens the lightbox at an index; undefined when the lightbox is disabled. */
  onOpen?: (index: number) => void;
}
