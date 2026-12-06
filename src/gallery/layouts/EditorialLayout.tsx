import { useMemo } from "react";
import { edgeForDisplay } from "../../sources/photos";
import { PhotoTile } from "./PhotoTile";
import { planEditorial } from "./plan";
import type { LayoutProps } from "./types";

/** Magazine-style storytelling: alternating full-bleed, paired and offset images with generous whitespace. */
export function EditorialLayout({ photos, config, device, width, dpr, onOpen }: LayoutProps) {
  const ratios = useMemo(() => photos.map((p) => p.width / p.height), [photos]);
  const blocks = useMemo(() => planEditorial(ratios, device), [ratios, device]);
  const gap = config.gallery.gap;
  const blockGap = Math.max(32, gap * (device === "mobile" ? 2.5 : 5));
  const caption = config.gallery.showFilenames;

  return (
    <div className="pg-editorial" style={{ gap: blockGap }}>
      {blocks.map((block) => {
        const key = block.items.join("-");
        if (block.kind === "row") {
          const total = block.items.reduce((sum, i) => sum + ratios[i], 0);
          const available = width - gap * (block.items.length - 1);
          return (
            <div key={key} className="pg-editorial-row" style={{ gap }}>
              {block.items.map((i) => {
                const share = ratios[i] / total;
                return (
                  <PhotoTile
                    key={photos[i].id}
                    photo={photos[i]}
                    index={i}
                    edge={edgeForDisplay(photos[i], available * share, undefined, dpr)}
                    caption={caption}
                    onOpen={onOpen}
                    style={{ flex: `${ratios[i]} 1 0%`, minWidth: 0 }}
                  />
                );
              })}
            </div>
          );
        }
        const i = block.items[0];
        const portrait = ratios[i] < 0.95;
        let fraction: number;
        let justify: "center" | "flex-start" | "flex-end" = "center";
        if (block.kind === "full") {
          fraction = portrait ? (device === "mobile" ? 1 : 0.56) : 1;
        } else {
          fraction = device === "mobile" ? 0.86 : portrait ? 0.4 : 0.62;
          justify = block.side === "right" ? "flex-end" : "flex-start";
        }
        return (
          <div key={key} className="pg-editorial-single" style={{ justifyContent: justify, paddingInline: block.kind === "offset" && device !== "mobile" ? "4%" : 0 }}>
            <PhotoTile
              photo={photos[i]}
              index={i}
              edge={edgeForDisplay(photos[i], width * fraction, undefined, dpr)}
              caption={caption}
              onOpen={onOpen}
              style={{ width: `${fraction * 100}%` }}
            />
          </div>
        );
      })}
    </div>
  );
}
