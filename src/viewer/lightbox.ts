import type { GalleryPhoto } from "../sources/types";
import { bucketSize, SIZE_BUCKETS } from "../sources/photos";
import "photoswipe/style.css";

/**
 * Fullscreen viewer built on PhotoSwipe 5 (loaded on demand).
 * Provides keyboard navigation, swipe and pinch-to-zoom gestures, zoom
 * transitions from the thumbnail, focus management, a per-photo download
 * button and a fullscreen toggle.
 */

export interface LightboxOptions {
  photos: GalleryPhoto[];
  index: number;
  /** Element containing the gallery tiles (for the zoom-in animation). */
  root?: HTMLElement | null;
  downloads: boolean;
  theme: { background: string; foreground: string };
  onClose?: () => void;
}

const ICON = (path: string) =>
  `<svg aria-hidden="true" class="pswp__icn" viewBox="0 0 32 32" width="32" height="32"><path d="${path}" style="fill:none;stroke:var(--pswp-icon-color)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const DOWNLOAD_ICON = ICON("M16 8v12m0 0-5-5m5 5 5-5M9 24h14");
const FULLSCREEN_ICON = ICON("M9 13V9h4m6 0h4v4m0 6v4h-4m-6 0H9v-4");

function screenEdge(): number {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  return bucketSize(Math.max(window.screen.width, window.screen.height) * dpr * 0.9) || SIZE_BUCKETS[SIZE_BUCKETS.length - 1];
}

/** Transparent pixel shown until a private photo has been downloaded. */
const BLANK = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

interface SlideData {
  src: string;
  msrc?: string;
  width: number;
  height: number;
  alt: string;
  title: string;
  downloadUrl: string | null;
  /** Filename for the download attribute (private blobs). */
  downloadName?: string;
}

export async function openLightbox(options: LightboxOptions): Promise<void> {
  const { default: PhotoSwipe } = await import("photoswipe");
  const edge = screenEdge();
  const candidates = options.photos.map((photo) => photo.sources(edge));
  const attempts = options.photos.map(() => 0);

  // Private photos: reuse the original the tile already downloaded (same
  // object URL, no second download); otherwise fetch it via the shared loader.
  const controller = new AbortController();
  const releases: Array<() => void> = [];
  const requested = new Set<number>();

  const dataSource: SlideData[] = options.photos.map((photo, i) => {
    const cached = photo.private?.loader.peek(photo.private.ref.fileId) ?? null;
    return {
      src: cached ?? candidates[i][0] ?? BLANK,
      msrc: photo.sources(400)[0],
      width: photo.width,
      height: photo.height,
      alt: photo.title,
      downloadUrl: photo.private ? (photo.private.canDownload ? cached : null) : photo.downloadUrl,
      downloadName: photo.private ? photo.name : undefined,
      title: photo.title,
    };
  });

  const style = document.documentElement.style;
  style.setProperty("--pg-pswp-bg", options.theme.background);
  style.setProperty("--pg-pswp-fg", options.theme.foreground);

  const pswp = new PhotoSwipe({
    dataSource,
    index: options.index,
    bgOpacity: 1,
    showHideAnimationType: "zoom",
    wheelToZoom: true,
    preload: [1, 2],
    padding: { top: 56, bottom: 56, left: 16, right: 16 },
    errorMsg: "This photo could not be loaded.",
    closeTitle: "Close (Esc)",
    zoomTitle: "Zoom",
    arrowPrevTitle: "Previous photo",
    arrowNextTitle: "Next photo",
    indexIndicatorSep: " / ",
  });

  // Zoom from / back to the clicked tile.
  pswp.addFilter("thumbEl", (thumbEl, _data, index) => {
    const el = options.root?.querySelector<HTMLElement>(`[data-pg-index="${index}"] img`);
    return (el ?? thumbEl) as HTMLElement;
  });
  pswp.addFilter("placeholderSrc", (placeholder, content) => {
    const el = options.root?.querySelector<HTMLImageElement>(`[data-pg-index="${content.index}"] img`);
    return el?.currentSrc || placeholder;
  });

  const loadPrivate = (index: number) => {
    const priv = options.photos[index]?.private;
    if (!priv || !priv.canDownload || requested.has(index)) return;
    requested.add(index);
    priv.loader
      .acquire(priv.ref, controller.signal)
      .then((image) => {
        if (controller.signal.aborted) return image.release();
        releases.push(image.release);
        const slide = dataSource[index];
        const changed = slide.src !== image.url;
        slide.src = image.url;
        slide.downloadUrl = image.url;
        if (changed) pswp.refreshSlideContent(index);
        pswp.dispatch("change");
      })
      .catch(() => requested.delete(index)); // shown as the slide's error message
  };
  const loadAround = () => {
    if (!options.photos.some((p) => p.private)) return;
    const i = pswp.currIndex;
    // The current photo and its direct neighbours (PhotoSwipe preloads the same range).
    for (const index of [i, i + 1, i - 1]) if (index >= 0 && index < dataSource.length) loadPrivate(index);
  };
  pswp.on("change", loadAround);
  pswp.on("afterInit", loadAround);

  // Fall back to the next URL candidate when a rendition fails (expired Drive link, etc.).
  pswp.on("loadError", (event) => {
    const index = event.content.index;
    if (attempts[index] + 1 < candidates[index].length) {
      attempts[index] += 1;
      dataSource[index].src = candidates[index][attempts[index]];
      pswp.refreshSlideContent(index);
    } else if (options.photos[index]?.private) {
      loadPrivate(index);
    }
  });

  pswp.on("uiRegister", () => {
    if (options.downloads) {
      pswp.ui?.registerElement({
        name: "download",
        title: "Download original",
        ariaLabel: "Download original",
        order: 8,
        isButton: true,
        tagName: "a",
        html: DOWNLOAD_ICON,
        onInit: (el, instance) => {
          const link = el as HTMLAnchorElement;
          link.setAttribute("rel", "noopener noreferrer");
          const update = () => {
            const data = instance.currSlide?.data as SlideData | undefined;
            const url = data?.downloadUrl;
            if (url) {
              link.href = url;
              // Private photos: save the blob already in memory under its filename.
              if (url.startsWith("blob:")) {
                link.removeAttribute("target");
                link.setAttribute("download", data?.downloadName ?? "");
              } else {
                link.setAttribute("target", "_blank");
                link.setAttribute("download", "");
              }
              link.style.display = "";
            } else {
              link.removeAttribute("href");
              link.style.display = "none";
            }
          };
          instance.on("change", update);
          update();
        },
      });
    }

    if (document.fullscreenEnabled) {
      pswp.ui?.registerElement({
        name: "fullscreen",
        title: "Toggle fullscreen",
        ariaLabel: "Toggle fullscreen",
        order: 9,
        isButton: true,
        html: FULLSCREEN_ICON,
        onClick: () => {
          if (document.fullscreenElement) void document.exitFullscreen();
          else void pswp.element?.requestFullscreen?.().catch(() => undefined);
        },
      });
    }

    pswp.ui?.registerElement({
      name: "caption",
      order: 9,
      isButton: false,
      appendTo: "root",
      onInit: (el, instance) => {
        el.setAttribute("aria-live", "polite");
        const update = () => {
          el.textContent = (instance.currSlide?.data as { title?: string } | undefined)?.title ?? "";
        };
        instance.on("change", update);
        update();
      },
    });
  });

  pswp.on("destroy", () => {
    controller.abort();
    for (const release of releases.splice(0)) release();
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    options.onClose?.();
  });

  pswp.init();
}
