import { edgeForDisplay } from "../../sources/photos";
import { PhotoTile } from "./PhotoTile";
import type { LayoutProps } from "./types";

const ASPECT = { square: 1, portrait: 4 / 5, landscape: 3 / 2 } as const;

/** Uniform grid: equal cells, photos cropped to fill (full photo in the lightbox). */
export function GridLayout({ photos, config, device, width, dpr, onOpen }: LayoutProps) {
  const columns = config.gallery.columns[device];
  const gap = config.gallery.gap;
  const cell = (width - gap * (columns - 1)) / columns;
  const aspect = ASPECT[config.gallery.gridAspect];
  return (
    <div className="pg-grid" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gap }}>
      {photos.map((photo, index) => (
        <PhotoTile
          key={photo.id}
          photo={photo}
          index={index}
          aspect={aspect}
          edge={edgeForDisplay(photo, cell, cell / aspect, dpr)}
          caption={config.gallery.showFilenames}
          onOpen={onOpen}
        />
      ))}
    </div>
  );
}
