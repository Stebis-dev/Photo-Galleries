import { ImageOff } from "lucide-react";
import { useContext, useEffect, useRef, useState, type CSSProperties } from "react";
import { createLimiter } from "../lib/limiter";
import type { GalleryPhoto } from "../sources/types";
import { recordDimensions } from "./dimensions";
import { ImageGateContext } from "./loading";

/** At most this many images download at the same time (keeps mobile networks responsive). */
const imageQueue = createLimiter(8);

interface SmartImageProps {
  photo: GalleryPhoto;
  /** Longest edge to request, in source pixels (use `edgeForDisplay`). */
  edge: number;
  alt?: string;
  className?: string;
  style?: CSSProperties;
  /** Load immediately (cover): ignores the viewport and the load gate. */
  eager?: boolean;
  /** Fade in once loaded. */
  fade?: boolean;
  onLoaded?: () => void;
  /** Every candidate URL failed. */
  onFailed?: () => void;
  draggable?: boolean;
}

/**
 * Lazy, queued image with a fallback chain of URLs (see `GalleryPhoto.sources`).
 * - waits until it is near the viewport and, unless eager, until the
 *   gallery's load gate opens (the cover has loaded first);
 * - never downgrades to a smaller rendition once a larger one was shown;
 * - tries the next candidate URL when one fails (e.g. an expired Drive link);
 * - shows a quiet placeholder when every candidate fails.
 */
export function SmartImage({ photo, edge, alt, className, style, eager = false, fade = true, onLoaded, onFailed, draggable }: SmartImageProps) {
  const ref = useRef<HTMLImageElement>(null);
  const gateOpen = useContext(ImageGateContext);
  const [visible, setVisible] = useState(eager);
  const active = visible && (eager || gateOpen);
  const onFailedRef = useRef(onFailed);
  onFailedRef.current = onFailed;
  const [maxEdge, setMaxEdge] = useState(edge);
  const [attempt, setAttempt] = useState(0);
  const [src, setSrc] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const release = useRef<(() => void) | null>(null);
  const srcRef = useRef<string | null>(null);

  // Only ever upgrade the requested size.
  useEffect(() => {
    if (edge > maxEdge) {
      setMaxEdge(edge);
      setAttempt(0);
    }
  }, [edge, maxEdge]);

  // Reset when the photo changes.
  useEffect(() => {
    setMaxEdge(edge);
    setAttempt(0);
    setLoaded(false);
    setFailed(false);
    setSrc(null);
    srcRef.current = null;
  }, [photo.id]);

  useEffect(() => {
    if (visible || !ref.current) return;
    const el = ref.current;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      // About half a screen ahead: enough to hide loading while scrolling,
      // without requesting photos the visitor may never reach.
      { rootMargin: "600px 200px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [visible]);

  useEffect(() => {
    if (!active) return;
    const candidates = photo.sources(maxEdge);
    const next = candidates[attempt];
    if (!next) {
      setFailed(true);
      onFailedRef.current?.();
      return;
    }
    if (next === srcRef.current) return;
    const controller = new AbortController();
    imageQueue
      .acquire(controller.signal)
      .then((done) => {
        release.current?.();
        release.current = done;
        srcRef.current = next;
        setSrc(next);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [active, attempt, maxEdge, photo]);

  useEffect(() => () => release.current?.(), []);

  const finish = () => {
    release.current?.();
    release.current = null;
  };

  if (failed) {
    return (
      <div
        className={`pg-image-error ${className ?? ""}`}
        style={style}
        role="img"
        aria-label={`${alt ?? photo.title} (could not be loaded)`}
      >
        <ImageOff aria-hidden size={20} strokeWidth={1.5} />
      </div>
    );
  }

  return (
    <img
      ref={ref}
      src={src ?? undefined}
      alt={alt ?? photo.title}
      className={className}
      draggable={draggable}
      decoding="async"
      style={{ ...style, opacity: fade && !loaded ? 0 : style?.opacity, transition: fade ? "opacity 600ms ease" : undefined }}
      onLoad={(event) => {
        finish();
        setLoaded(true);
        const img = event.currentTarget;
        if (!photo.hasDimensions) recordDimensions(photo.id, img.naturalWidth, img.naturalHeight);
        onLoaded?.();
      }}
      onError={() => {
        finish();
        if (src) setAttempt((a) => a + 1);
      }}
    />
  );
}
