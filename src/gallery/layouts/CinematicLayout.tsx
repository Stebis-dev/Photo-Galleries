import { useMemo } from "react";
import { edgeForDisplay } from "../../sources/photos";
import { PhotoTile } from "./PhotoTile";
import { CINEMATIC_RATIO, planCinematic } from "./plan";
import type { LayoutProps } from "./types";

/** Full-bleed widescreen bands; portraits share a band. Tiles are cropped, the lightbox shows the full frame. */
export function CinematicLayout({ photos, config, device, width, dpr, onOpen }: LayoutProps) {
  const ratios = useMemo(() => photos.map((p) => p.width / p.height), [photos]);
  const bands = useMemo(() => planCinematic(ratios, device), [ratios, device]);
  const gap = config.gallery.gap;
  const bandRatio = CINEMATIC_RATIO[device];
  const bandHeight = width / bandRatio;
  return (
    <div className="pg-cinematic" style={{ gap }}>
      {bands.map((band) => {
        const cellWidth = (width - gap * (band.length - 1)) / band.length;
        return (
          <div key={band.join("-")} className="pg-cinematic-band" style={{ gap, aspectRatio: String(bandRatio) }}>
            {band.map((i) => (
              <PhotoTile
                key={photos[i].id}
                photo={photos[i]}
                index={i}
                aspect={cellWidth / bandHeight}
                edge={edgeForDisplay(photos[i], cellWidth, bandHeight, dpr)}
                caption={false}
                onOpen={onOpen}
                className="pg-cinematic-cell"
                style={{ flex: "1 1 0%", minWidth: 0 }}
                frameStyle={{ height: "100%", aspectRatio: "auto" }}
              />
            ))}
          </div>
        );
      })}
    </div>
  );
}
