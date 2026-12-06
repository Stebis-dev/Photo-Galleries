import { edgeForDisplay } from "../../sources/photos";
import { planMasonryColumns } from "./plan";
import { PhotoTile } from "./PhotoTile";
import type { LayoutProps } from "./types";

/**
 * Columns of photos at their natural proportions, filled in reading order
 * (see planMasonryColumns), so the configured sort order is what visitors see.
 */
export function MasonryLayout({ photos, config, device, width, dpr, onOpen }: LayoutProps) {
  const gap = config.gallery.gap;
  const columns = planMasonryColumns(photos.length, config.gallery.columns[device]);
  const columnWidth = (width - gap * (columns.length - 1)) / columns.length;
  return (
    <div className="pg-masonry" style={{ gap }}>
      {columns.map((items, column) => (
        <div key={column} className="pg-masonry-column" style={{ gap }}>
          {items.map((index) => {
            const photo = photos[index];
            return (
              <PhotoTile
                key={photo.id}
                photo={photo}
                index={index}
                edge={edgeForDisplay(photo, columnWidth, undefined, dpr)}
                caption={config.gallery.showFilenames}
                onOpen={onOpen}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}
