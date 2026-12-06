import { MasonryPhotoAlbum, RowsPhotoAlbum, type Photo } from "react-photo-album";
import "react-photo-album/masonry.css";
import "react-photo-album/rows.css";
import { useMemo, type ComponentPropsWithoutRef } from "react";
import { edgeForDisplay } from "../../sources/photos";
import type { GalleryPhoto } from "../../sources/types";
import { SmartImage } from "../SmartImage";
import type { LayoutProps } from "./types";

interface AlbumPhoto extends Photo {
  data: GalleryPhoto;
}

function useAlbumPhotos(photos: GalleryPhoto[]): AlbumPhoto[] {
  return useMemo(
    () =>
      photos.map((photo) => ({
        key: photo.id,
        // React Photo Album needs a src for its own <img>; ours is rendered by SmartImage.
        src: "",
        width: photo.width,
        height: photo.height,
        alt: photo.title,
        label: `View ${photo.title} fullscreen`,
        data: photo,
      })),
    [photos],
  );
}

function shared({ config, dpr, onOpen }: LayoutProps) {
  return {
    spacing: config.gallery.gap,
    padding: 0,
    defaultContainerWidth: 1200,
    onClick: onOpen ? ({ index }: { index: number }) => onOpen(index) : undefined,
    componentsProps: {
      wrapper: ({ index }: { index: number }) => ({ "data-pg-index": index }) as ComponentPropsWithoutRef<"div">,
      button: ({ index }: { index: number }) => ({ "data-pg-index": index }) as ComponentPropsWithoutRef<"button">,
    },
    render: {
      image: (props: ComponentPropsWithoutRef<"img">, { photo, width }: { photo: AlbumPhoto; width: number }) => (
        <SmartImage
          photo={photo.data}
          edge={edgeForDisplay(photo.data, width, undefined, dpr)}
          className={props.className}
          style={props.style}
          alt={photo.data.title}
        />
      ),
      extras: config.gallery.showFilenames
        ? (_: object, { photo }: { photo: AlbumPhoto }) => <span className="pg-caption">{photo.data.title}</span>
        : undefined,
    },
  };
}

export function MasonryLayout(props: LayoutProps) {
  const photos = useAlbumPhotos(props.photos);
  const columns = Math.min(props.config.gallery.columns[props.device], Math.max(1, photos.length));
  return <MasonryPhotoAlbum<AlbumPhoto> photos={photos} columns={columns} {...shared(props)} />;
}

export function JustifiedLayout(props: LayoutProps) {
  const photos = useAlbumPhotos(props.photos);
  // "Columns" acts as density for justified rows: more columns → shorter rows.
  const density = props.config.gallery.columns[props.device];
  const targetRowHeight = Math.max(140, Math.min(560, (props.width / Math.max(density, 1)) * 0.72));
  return (
    <RowsPhotoAlbum<AlbumPhoto>
      photos={photos}
      targetRowHeight={targetRowHeight}
      rowConstraints={{ singleRowMaxHeight: targetRowHeight * 1.4, maxPhotos: props.device === "mobile" ? 3 : 6 }}
      {...shared(props)}
    />
  );
}
