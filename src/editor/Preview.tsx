import { Crosshair, Move, RotateCcw, ZoomIn } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { LIMITS } from "../config/defaults";
import type { CoverFraming, Device, GalleryConfig } from "../config/types";
import type { CoverEditing } from "../cover/Cover";
import { centeredFraming, resolveFraming, zoomFraming } from "../cover/framing";
import { GalleryView } from "../gallery/GalleryView";
import { useElementSize } from "../lib/hooks";
import { sortPhotos } from "../sources/photos";
import type { LoadedGallery } from "../sources/types";
import { Button } from "./controls/ui";

export const DEVICE_SIZES: Record<Exclude<Device, "desktop">, { width: number; height: number }> = {
  tablet: { width: 820, height: 1180 },
  mobile: { width: 390, height: 844 },
};

interface PreviewProps {
  gallery: LoadedGallery;
  config: GalleryConfig;
  device: Device;
  repositioning: boolean;
  setRepositioning: (value: boolean) => void;
  onFramingChange: (device: Device, framing: CoverFraming, discrete?: boolean) => void;
  /** Rounds the stored framing once a gesture ends. */
  onFramingCommit: (device: Device) => void;
  /** Bumped by the sidebar to scroll the preview back to the cover. */
  scrollToTopSignal: number;
  /** Private galleries: changes when a new Google token arrives (images retry). */
  imageEpoch?: number;
}

/**
 * Live preview: renders the real `GalleryView` inside a simulated device
 * viewport (scaled to fit), so breakpoints, cover heights and framing match
 * the published gallery exactly.
 */
export function Preview({ gallery, config, device, repositioning, setRepositioning, onFramingChange, onFramingCommit, scrollToTopSignal, imageEpoch }: PreviewProps) {
  const [areaRef, area] = useElementSize<HTMLDivElement>();
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);

  const frame = useMemo(() => {
    const padding = device === "desktop" ? 0 : 32;
    const availW = Math.max(200, area.width - padding * 2);
    const availH = Math.max(200, area.height - padding * 2);
    if (device === "desktop") {
      const width = Math.max(availW, 1180);
      const scale = availW / width;
      return { width, height: availH / scale, scale };
    }
    const size = DEVICE_SIZES[device];
    const scale = Math.min(1, availW / size.width, availH / size.height);
    return { ...size, scale };
  }, [area.width, area.height, device]);

  useEffect(() => {
    scroller?.scrollTo({ top: 0, behavior: "smooth" });
  }, [scrollToTopSignal, scroller]);

  useEffect(() => {
    if (repositioning) scroller?.scrollTo({ top: 0, behavior: "smooth" });
  }, [repositioning, scroller]);

  const coverEditing: CoverEditing = {
    active: repositioning,
    onFramingChange: (d, framing) => onFramingChange(d, framing),
    onCommit: () => onFramingCommit(device),
    overlay: repositioning ? (
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="absolute inset-0 border-2 border-white/80" />
        <div className="absolute inset-y-0 left-1/3 w-px bg-white/45" />
        <div className="absolute inset-y-0 left-2/3 w-px bg-white/45" />
        <div className="absolute inset-x-0 top-1/3 h-px bg-white/45" />
        <div className="absolute inset-x-0 top-2/3 h-px bg-white/45" />
      </div>
    ) : (
      <button
        type="button"
        data-cover-ui
        onClick={() => setRepositioning(true)}
        className="absolute top-4 right-4 z-10 inline-flex items-center gap-1.5 rounded-md bg-black/55 px-3 py-1.5 text-xs font-medium text-white opacity-0 backdrop-blur transition group-hover/preview:opacity-100 focus:opacity-100"
        style={{ fontFamily: "Inter Variable, system-ui, sans-serif", fontSize: 12 / Math.max(frame.scale, 0.5) }}
      >
        <Move size={14 / Math.max(frame.scale, 0.5)} aria-hidden /> Reposition cover
      </button>
    ),
  };

  const coverPhoto =
    gallery.photos.find((p) => p.id === config.cover.fileId) ?? sortPhotos(gallery.photos, config.gallery.sortBy, config.gallery.sortDirection)[0];
  const coverImage = coverPhoto ? { width: coverPhoto.width, height: coverPhoto.height } : { width: 3, height: 2 };

  const ready = area.width > 0;
  const rounded = device === "desktop" ? "" : device === "mobile" ? "rounded-[44px]" : "rounded-[28px]";

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {repositioning && (
        <RepositionBar
          config={config}
          device={device}
          image={coverImage}
          onFramingChange={onFramingChange}
          onFramingCommit={onFramingCommit}
          onDone={() => setRepositioning(false)}
        />
      )}
      <div ref={areaRef} className={`relative min-h-0 flex-1 overflow-hidden ${device === "desktop" ? "" : "grid place-items-center"}`}>
        {ready && (
          <div
            className={`group/preview relative overflow-hidden bg-white ${device === "desktop" ? "" : `shadow-2xl ring-8 ring-stone-900 ${rounded}`}`}
            style={{ width: frame.width * frame.scale, height: frame.height * frame.scale }}
          >
            <div
              ref={setScroller}
              className={`no-scrollbar absolute top-0 left-0 origin-top-left overflow-x-hidden overflow-y-auto overscroll-contain ${rounded}`}
              style={{ width: frame.width, height: frame.height, transform: `scale(${frame.scale})` }}
              data-preview-scroller
            >
              <GalleryView
                gallery={gallery}
                config={config}
                viewport={{ vh: `${frame.height / 100}px`, heightPx: frame.height, preview: true }}
                coverEditing={coverEditing}
                scrollContainer={scroller}
                imageEpoch={imageEpoch}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function RepositionBar({
  config,
  device,
  image,
  onFramingChange,
  onFramingCommit,
  onDone,
}: {
  config: GalleryConfig;
  device: Device;
  image: { width: number; height: number };
  onFramingChange: PreviewProps["onFramingChange"];
  onFramingCommit: PreviewProps["onFramingCommit"];
  onDone: () => void;
}) {
  const framing = resolveFraming(config, device);
  const setZoom = (zoom: number) => {
    const el = document.querySelector<HTMLElement>("[data-preview-scroller] .pg-cover-frame");
    const frame = el ? { width: el.offsetWidth, height: el.offsetHeight } : { width: 1600, height: 900 };
    onFramingChange(device, zoomFraming(framing, zoom, frame, image));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onDone();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDone]);

  return (
    <div className="z-20 mx-auto my-3 flex max-w-[calc(100%-24px)] shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-xl border border-stone-200 bg-white px-3 py-2 shadow-md" role="toolbar" aria-label="Cover framing">
      <span className="text-xs text-stone-600">
        <strong className="font-semibold text-stone-900 capitalize">{device}</strong> framing · drag the photo, scroll or pinch to zoom
      </span>
      <label className="flex items-center gap-2 text-xs text-stone-600">
        <ZoomIn size={14} aria-hidden />
        <span className="sr-only">Zoom</span>
        <input
          type="range"
          className="editor-range w-28"
          min={LIMITS.zoom.min}
          max={LIMITS.zoom.max}
          step={0.01}
          value={framing.zoom}
          style={{ "--fill": `${((framing.zoom - 1) / 3) * 100}%` } as React.CSSProperties}
          onChange={(e) => setZoom(Number(e.target.value))}
          onPointerUp={() => onFramingCommit(device)}
          onKeyUp={() => onFramingCommit(device)}
          aria-valuetext={`${Math.round(framing.zoom * 100)}%`}
        />
        <span className="w-9 tabular-nums">{Math.round(framing.zoom * 100)}%</span>
      </label>
      <Button variant="ghost" onClick={() => onFramingChange(device, centeredFraming(framing), true)} title="Center the photo">
        <Crosshair size={14} aria-hidden /> Center
      </Button>
      <Button variant="ghost" onClick={() => onFramingChange(device, { ...framing, x: 0.5, y: 0.5, zoom: 1 }, true)} title="Reset position and zoom">
        <RotateCcw size={14} aria-hidden /> Reset
      </Button>
      <Button variant="primary" onClick={onDone}>
        Done
      </Button>
    </div>
  );
}
