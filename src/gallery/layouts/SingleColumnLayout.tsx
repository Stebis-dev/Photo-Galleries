import { edgeForDisplay } from "../../sources/photos";
import { useViewport } from "../viewport";
import { PhotoTile } from "./PhotoTile";
import type { LayoutProps } from "./types";

/** One photo after another, each shown whole and as large as the screen allows. */
export function SingleColumnLayout({ photos, config, device, width, dpr, onOpen }: LayoutProps) {
  const { heightPx } = useViewport();
  const column = Math.min(width, 1080);
  const maxHeight = heightPx * (device === "mobile" ? 0.8 : 0.86);
  const gap = Math.max(device === "mobile" ? 24 : 40, config.gallery.gap * 3);
  return (
    <div className="pg-single" style={{ gap, maxWidth: column }}>
      {photos.map((photo, index) => {
        const ratio = photo.width / photo.height;
        const w = Math.min(column, maxHeight * ratio);
        return (
          <PhotoTile
            key={photo.id}
            photo={photo}
            index={index}
            edge={edgeForDisplay(photo, w, undefined, dpr)}
            caption={config.gallery.showFilenames}
            onOpen={onOpen}
            style={{ width: w, maxWidth: "100%" }}
          />
        );
      })}
    </div>
  );
}
