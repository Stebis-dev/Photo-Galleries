import { ChevronDown } from "lucide-react";
import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { CoverFraming, Device, GalleryConfig } from "../config/types";
import { fontStack } from "../lib/fonts";
import { useDevicePixelRatio, useElementSize } from "../lib/hooks";
import { bucketSize } from "../sources/photos";
import type { GalleryPhoto } from "../sources/types";
import { SmartImage } from "../gallery/SmartImage";
import { useViewport } from "../gallery/viewport";
import { framingStyle, requiredSourceEdge, resolveFraming } from "./framing";
import { useCoverGestures } from "./useCoverGestures";

/**
 * Cover (hero) renderer shared by the public gallery and the editor preview.
 * In the editor, `editing` turns the image frame into a direct-manipulation
 * surface; the rendering path is otherwise identical.
 */

export interface CoverEditing {
  /** Gestures are active (reposition mode). */
  active: boolean;
  onFramingChange: (device: Device, framing: CoverFraming) => void;
  onCommit?: () => void;
  /** Extra UI drawn on top of the frame (toolbar, hints). Mark interactive parts with data-cover-ui. */
  overlay?: ReactNode;
}

interface CoverProps {
  config: GalleryConfig;
  photo: GalleryPhoto | undefined;
  editing?: CoverEditing;
  onScrollDown?: () => void;
  /** The cover image finished loading (or failed): other images may start. */
  onImageSettled?: () => void;
}

const FONT_SCALE: Record<Device, number> = { desktop: 1, tablet: 0.78, mobile: 0.56 };
const EDGE_PADDING: Record<Device, number> = { desktop: 64, tablet: 40, mobile: 22 };

export function Cover({ config, photo, editing, onScrollDown, onImageSettled }: CoverProps) {
  const { device, vh } = useViewport();
  const { cover, appearance, photographer } = config;
  const style = cover.enabled ? cover.style : "none";
  const framing = resolveFraming(config, device);
  const height = `calc(${vh} * ${framing.height})`;
  const pad = EDGE_PADDING[device];

  const fontSize = Math.max(28, Math.round(cover.text.fontSize * FONT_SCALE[device]));
  const overlayText = style === "fullscreen" || style === "banner";
  const textColor = overlayText ? cover.text.color : appearance.textColor;
  const family = fontStack(cover.text.fontFamily || appearance.headingFont, "serif");

  const textBlock = (
    <div
      className="pg-cover-text"
      style={{ color: textColor, textAlign: cover.text.align, fontFamily: family, maxWidth: overlayText ? "min(100%, 1100px)" : undefined }}
    >
      <h1
        className="pg-cover-title"
        style={{
          fontSize,
          textTransform: cover.text.uppercase ? "uppercase" : undefined,
          letterSpacing: cover.text.uppercase ? "0.08em" : "-0.01em",
        }}
      >
        {config.title}
      </h1>
      {config.subtitle && <p className="pg-cover-subtitle">{config.subtitle}</p>}
      {cover.text.showPhotographer && photographer.name && <p className="pg-cover-byline">{photographer.name}</p>}
    </div>
  );

  if (style === "none" || !photo) {
    return (
      <header className="pg-cover-none" style={{ paddingTop: device === "mobile" ? 72 : 120, paddingInline: pad }}>
        {textBlock}
      </header>
    );
  }

  const frame = (frameStyle: CSSProperties, children?: ReactNode) => (
    <CoverFrame photo={photo} framing={framing} device={device} config={config} editing={editing} style={frameStyle} onImageSettled={onImageSettled}>
      {children}
    </CoverFrame>
  );

  if (overlayText) {
    const [vertical, horizontal] = cover.text.position.split("-") as [string, string];
    const justify = { top: "flex-start", center: "center", bottom: "flex-end" }[vertical];
    const align = { left: "flex-start", center: "center", right: "flex-end" }[horizontal];
    const showIndicator = cover.showScrollIndicator && !editing?.active;
    return (
      <section className={`pg-cover pg-cover-${style}`} aria-label="Cover">
        {frame(
          { height, width: "100%" },
          <div
            className="pg-cover-overlay-text"
            style={{
              justifyContent: justify,
              alignItems: align,
              padding: `${pad + (vertical === "top" ? 24 : 0)}px ${pad}px ${pad + (vertical === "bottom" && showIndicator ? 56 : 0)}px`,
              opacity: editing?.active ? 0.35 : 1,
            }}
          >
            {textBlock}
          </div>,
        )}
        {showIndicator && (
          <button type="button" className="pg-scroll-indicator" style={{ color: cover.text.color }} onClick={onScrollDown} aria-label="Scroll to photos">
            <ChevronDown aria-hidden size={26} strokeWidth={1.2} />
          </button>
        )}
      </section>
    );
  }

  if (style === "split") {
    const stacked = device === "mobile";
    return (
      <section className="pg-cover pg-cover-split" aria-label="Cover" style={{ gridTemplateColumns: stacked ? "1fr" : "1.15fr 1fr" }}>
        {frame({ height, width: "100%" })}
        <div className="pg-cover-split-text" style={{ padding: stacked ? `40px ${pad}px 8px` : `${pad}px ${pad * 1.25}px` }}>
          {textBlock}
        </div>
      </section>
    );
  }

  if (style === "framed") {
    return (
      <section className="pg-cover pg-cover-framed" aria-label="Cover" style={{ padding: `${device === "mobile" ? 14 : pad * 0.75}px ${device === "mobile" ? 14 : pad}px 0` }}>
        <div style={{ maxWidth: config.gallery.maxWidth, marginInline: "auto" }}>
          {frame({ height, width: "100%" })}
          <div style={{ paddingTop: device === "mobile" ? 32 : 56 }}>{textBlock}</div>
        </div>
      </section>
    );
  }

  // minimal
  return (
    <section className="pg-cover pg-cover-minimal" aria-label="Cover" style={{ paddingInline: device === "mobile" ? 14 : pad }}>
      <div style={{ maxWidth: config.gallery.maxWidth, marginInline: "auto" }}>
        <div style={{ padding: device === "mobile" ? "64px 8px 32px" : "112px 0 56px" }}>{textBlock}</div>
        {frame({ height, width: "100%" })}
      </div>
    </section>
  );
}

interface CoverFrameProps {
  photo: GalleryPhoto;
  framing: CoverFraming;
  device: Device;
  config: GalleryConfig;
  editing?: CoverEditing;
  style?: CSSProperties;
  children?: ReactNode;
  onImageSettled?: () => void;
}

/** The cropped, zoomed cover image. Pure CSS rendering → identical everywhere. */
export function CoverFrame({ photo, framing, device, config, editing, style, children, onImageSettled }: CoverFrameProps) {
  const [ref, size] = useElementSize<HTMLDivElement>();
  const dpr = useDevicePixelRatio();
  const [loaded, setLoaded] = useState(false);
  const image = { width: photo.width, height: photo.height };
  const imgStyle = framingStyle(framing);
  const edge = bucketSize(requiredSourceEdge(size.width ? size : { width: 1600, height: 1000 }, image, framing.zoom, dpr));
  const active = Boolean(editing?.active);
  const previewPhotoId = useRef(photo.id);
  if (previewPhotoId.current !== photo.id) {
    previewPhotoId.current = photo.id;
    if (loaded) setLoaded(false);
  }

  useCoverGestures(ref, {
    enabled: active,
    framing,
    image,
    onChange: (next) => editing?.onFramingChange(device, next),
    onCommit: editing?.onCommit,
  });

  return (
    <div
      ref={ref}
      className={`pg-cover-frame ${active ? "is-editing" : ""}`}
      style={style}
      tabIndex={active ? 0 : undefined}
      role={active ? "application" : undefined}
      aria-label={active ? "Cover image. Drag or use arrow keys to reposition; scroll, pinch or press plus and minus to zoom." : undefined}
    >
      {/* Tiny blurred preview while the full rendition loads (progressive loading). */}
      {!loaded && photo.sources(64)[0] && (
        <img
          src={photo.sources(64)[0]}
          alt=""
          aria-hidden
          className="pg-cover-img pg-cover-blur"
          style={imgStyle}
          draggable={false}
          onError={(event) => (event.currentTarget.style.visibility = "hidden")}
        />
      )}
      <SmartImage
        key={photo.id}
        photo={photo}
        edge={edge}
        eager
        alt=""
        className="pg-cover-img"
        style={imgStyle}
        draggable={false}
        onLoaded={() => {
          setLoaded(true);
          onImageSettled?.();
        }}
        onFailed={onImageSettled}
      />
      <div className="pg-cover-overlay" style={{ background: config.cover.overlay.color, opacity: config.cover.overlay.opacity }} />
      {children}
      {editing?.overlay}
    </div>
  );
}
