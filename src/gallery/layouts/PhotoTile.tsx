import type { CSSProperties } from "react";
import type { GalleryPhoto } from "../../sources/types";
import { SmartImage } from "../SmartImage";

interface PhotoTileProps {
  photo: GalleryPhoto;
  index: number;
  /** Longest source edge to request. */
  edge: number;
  /** Forced aspect ratio (width / height); natural ratio when omitted. */
  aspect?: number;
  caption?: boolean;
  onOpen?: (index: number) => void;
  className?: string;
  style?: CSSProperties;
  frameStyle?: CSSProperties;
}

/** A single photo with reserved space (no layout shift), optional caption and lightbox trigger. */
export function PhotoTile({ photo, index, edge, aspect, caption, onOpen, className, style, frameStyle }: PhotoTileProps) {
  const ratio = aspect ?? photo.width / photo.height;
  const image = <SmartImage photo={photo} edge={edge} className="pg-fill" />;
  return (
    <figure className={`pg-tile ${className ?? ""}`} style={style} data-pg-index={index}>
      <div className="pg-tile-frame" style={{ aspectRatio: String(ratio), ...frameStyle }}>
        {onOpen ? (
          <button type="button" className="pg-tile-button" onClick={() => onOpen(index)} aria-label={`View ${photo.title} fullscreen`}>
            {image}
          </button>
        ) : (
          image
        )}
      </div>
      {caption && <figcaption className="pg-caption">{photo.title}</figcaption>}
    </figure>
  );
}
