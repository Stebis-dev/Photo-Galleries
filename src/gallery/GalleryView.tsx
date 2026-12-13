import { Download, ImageOff } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { GalleryConfig } from "../config/types";
import { Cover, type CoverEditing } from "../cover/Cover";
import { deviceForWidth } from "../cover/framing";
import { fontStack, loadFont } from "../lib/fonts";
import { useDevicePixelRatio, useElementSize } from "../lib/hooks";
import { sortPhotos } from "../sources/photos";
import type { LoadedGallery } from "../sources/types";
import { openLightbox } from "../viewer/lightbox";
import { useResolvedPhotos } from "./dimensions";
import { LAYOUT_COMPONENTS } from "./layouts";
import { BATCH_SIZE, COVER_WAIT_MS, ImageEpochContext, ImageGateContext, nextBatchLimit } from "./loading";
import { ViewportContext, type GalleryViewport } from "./viewport";

interface GalleryViewProps {
  gallery: LoadedGallery;
  config: GalleryConfig;
  /** CSS length of 1% viewport height and its pixel value. */
  viewport: { vh: string; heightPx: number; preview?: boolean };
  coverEditing?: CoverEditing;
  /** Scroll container (editor preview); defaults to the window. */
  scrollContainer?: HTMLElement | null;
  /** Extra controls in the sticky bar (e.g. the Google account menu of private galleries). */
  barActions?: ReactNode;
  /** Rendered inside the gallery root, so it inherits the theme (e.g. a reconnect notice). */
  overlay?: ReactNode;
  /** See ImageEpochContext. */
  imageEpoch?: number;
}

const SIDE_PADDING = { desktop: 40, tablet: 28, mobile: 12 } as const;

export function GalleryView({ gallery, config, viewport, coverEditing, scrollContainer, barActions, overlay, imageEpoch = 0 }: GalleryViewProps) {
  const [rootRef, rootSize] = useElementSize<HTMLDivElement>();
  const [contentRef, contentSize] = useElementSize<HTMLDivElement>();
  const introRef = useRef<HTMLDivElement>(null);
  const dpr = useDevicePixelRatio();
  const device = deviceForWidth(rootSize.width || window.innerWidth);
  const { appearance, gallery: g, features } = config;

  useEffect(() => {
    void loadFont(appearance.headingFont);
    void loadFont(appearance.bodyFont);
    if (config.cover.text.fontFamily) void loadFont(config.cover.text.fontFamily);
  }, [appearance.headingFont, appearance.bodyFont, config.cover.text.fontFamily]);

  const resolved = useResolvedPhotos(gallery.photos);
  const photos = useMemo(() => sortPhotos(resolved, g.sortBy, g.sortDirection), [resolved, g.sortBy, g.sortDirection]);
  const coverPhoto = useMemo(
    () => resolved.find((p) => p.id === config.cover.fileId) ?? photos[0],
    [resolved, photos, config.cover.fileId],
  );

  // 1) Cover first: other images wait until it has loaded or failed (or a timeout).
  const coverHasImage = config.cover.enabled && config.cover.style !== "none" && Boolean(coverPhoto);
  const [gateOpen, setGateOpen] = useState(!coverHasImage);
  const openGate = useCallback(() => setGateOpen(true), []);
  useEffect(() => {
    if (gateOpen) return;
    if (!coverHasImage) {
      setGateOpen(true);
      return;
    }
    const timer = window.setTimeout(() => setGateOpen(true), COVER_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [gateOpen, coverHasImage]);

  // 2) Then photos are rendered in batches as the visitor scrolls towards the end.
  const [limit, setLimit] = useState(BATCH_SIZE);
  useEffect(() => setLimit(BATCH_SIZE), [gallery]);
  const shown = useMemo(() => (photos.length > limit ? photos.slice(0, limit) : photos), [photos, limit]);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const laidOut = contentSize.width > 0;
  useEffect(() => {
    const el = sentinelRef.current;
    if (!gateOpen || !laidOut || !el || limit >= photos.length) return;
    // Re-created after every batch, so a still-visible sentinel triggers the next one.
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setLimit((current) => nextBatchLimit(current, photos.length));
      },
      { root: scrollContainer ?? null, rootMargin: "600px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [gateOpen, limit, photos.length, scrollContainer, laidOut]);

  const ctx: GalleryViewport = useMemo(
    () => ({ width: rootSize.width, device, vh: viewport.vh, heightPx: viewport.heightPx, preview: Boolean(viewport.preview) }),
    [rootSize.width, device, viewport.vh, viewport.heightPx, viewport.preview],
  );

  const onOpen = useCallback(
    (index: number) => {
      void openLightbox({
        photos,
        index,
        root: contentRef.current,
        downloads: features.downloads,
        theme: { background: appearance.backgroundColor, foreground: appearance.textColor },
      });
    },
    [photos, contentRef, features.downloads, appearance.backgroundColor, appearance.textColor],
  );

  const scrollToIntro = () => {
    const target = introRef.current;
    if (!target) return;
    if (scrollContainer) scrollContainer.scrollTo({ top: target.offsetTop, behavior: "smooth" });
    else target.scrollIntoView({ behavior: "smooth" });
  };

  const fullBleed = g.layout === "cinematic";
  const pad = fullBleed ? Math.min(g.gap, SIDE_PADDING[device]) : SIDE_PADDING[device];
  const Layout = LAYOUT_COMPONENTS[g.layout];
  const downloadAll = features.downloadAll && gallery.folderUrl;

  const vars = {
    "--g-bg": appearance.backgroundColor,
    "--g-text": appearance.textColor,
    "--g-heading": fontStack(appearance.headingFont, "serif"),
    "--g-body": fontStack(appearance.bodyFont, "sans"),
    "--g-vh": viewport.vh,
  } as CSSProperties;

  return (
    <ViewportContext.Provider value={ctx}>
      <ImageGateContext.Provider value={gateOpen}>
      <ImageEpochContext.Provider value={imageEpoch}>
      <div ref={rootRef} className={`pg-root pg-theme-${appearance.theme} pg-device-${device}`} style={vars}>
        <Cover config={config} photo={coverPhoto} editing={coverEditing} onScrollDown={scrollToIntro} onImageSettled={openGate} />

        <div ref={introRef} />
        <header className="pg-bar" style={{ paddingInline: SIDE_PADDING[device] }}>
          <div className="pg-bar-inner" style={{ maxWidth: fullBleed ? undefined : g.maxWidth }}>
            <div className="pg-bar-title">
              <span className="pg-bar-name">{config.title}</span>
              {config.photographer.name && <span className="pg-bar-sub">{config.photographer.name}</span>}
            </div>
            <div className="pg-bar-actions">
              {downloadAll && (
                <a
                  className="pg-button"
                  href={gallery.folderUrl!}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Opens the Google Drive folder. Use Drive's “Download all” to get every photo as a ZIP."
                >
                  <Download aria-hidden size={15} strokeWidth={1.6} />
                  <span>{device === "mobile" ? "All" : "Download all"}</span>
                </a>
              )}
              {barActions}
            </div>
          </div>
        </header>

        {config.description && (
          <section className="pg-intro" style={{ paddingInline: SIDE_PADDING[device] }}>
            <p className="pg-description">{config.description}</p>
          </section>
        )}

        <main ref={contentRef} className="pg-content" style={{ maxWidth: fullBleed ? undefined : g.maxWidth + pad * 2, paddingInline: pad }}>
          {photos.length === 0 ? (
            <div className="pg-empty">
              <ImageOff aria-hidden size={28} strokeWidth={1.2} />
              <p>This gallery does not contain any photos yet.</p>
            </div>
          ) : (
            contentSize.width > 0 && (
              <Layout
                photos={shown}
                config={config}
                device={device}
                width={contentSize.width}
                dpr={dpr}
                onOpen={features.fullscreen ? onOpen : undefined}
              />
            )
          )}
          {laidOut && shown.length < photos.length && <div ref={sentinelRef} className="pg-more" aria-hidden />}
        </main>

        <footer className="pg-footer" style={{ paddingInline: SIDE_PADDING[device] }}>
          {config.photographer.logoUrl && (
            <img className="pg-logo" src={config.photographer.logoUrl} alt={config.photographer.name || "Logo"} referrerPolicy="no-referrer" />
          )}
          {config.photographer.name && (
            <p className="pg-footer-name">
              {config.photographer.website ? (
                <a href={config.photographer.website} target="_blank" rel="noopener noreferrer">
                  {config.photographer.name}
                </a>
              ) : (
                config.photographer.name
              )}
            </p>
          )}
          <p className="pg-footer-meta">
            {photos.length} {photos.length === 1 ? "photograph" : "photographs"}
          </p>
          <p className="pg-footer-legal">
            <a href={`${import.meta.env.BASE_URL}privacy/`}>Privacy</a>
            <span aria-hidden> · </span>
            <a href={`${import.meta.env.BASE_URL}terms/`}>Terms</a>
          </p>
          {gallery.credits && gallery.credits.length > 0 && (
            <p className="pg-credits">
              Demo photographs from{" "}
              <a href="https://unsplash.com" target="_blank" rel="noopener noreferrer">
                Unsplash
              </a>{" "}
              (Unsplash License) by{" "}
              {gallery.credits.map((c, i) => (
                <span key={c.author}>
                  <a href={c.url} target="_blank" rel="noopener noreferrer">
                    {c.author}
                  </a>
                  {i < gallery.credits!.length - 1 ? ", " : "."}
                </span>
              ))}
            </p>
          )}
        </footer>
        {overlay}
      </div>
      </ImageEpochContext.Provider>
      </ImageGateContext.Provider>
    </ViewportContext.Provider>
  );
}
