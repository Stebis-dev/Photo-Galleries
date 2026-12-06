import { useEffect, useRef, type RefObject } from "react";
import type { CoverFraming } from "../config/types";
import { panFraming, zoomFraming, type Size } from "./framing";

export interface CoverGestureOptions {
  enabled: boolean;
  framing: CoverFraming;
  image: Size;
  onChange: (framing: CoverFraming) => void;
  /** Called when a drag/pinch gesture ends (e.g. to round values). */
  onCommit?: () => void;
}

/**
 * Pointer, touch, wheel and keyboard manipulation of a cover frame:
 * - drag with mouse, pen or one finger to reposition;
 * - pinch with two fingers or scroll the wheel to zoom around the pointer;
 * - arrow keys move (Shift = faster), +/- zoom.
 *
 * Works inside CSS-scaled device previews: pointer deltas are converted to
 * the frame's own (unscaled) pixel space.
 */
export function useCoverGestures(ref: RefObject<HTMLElement | null>, options: CoverGestureOptions) {
  const latest = useRef(options);
  latest.current = options;

  useEffect(() => {
    const el = ref.current;
    if (!el || !options.enabled) return;

    const pointers = new Map<number, { x: number; y: number }>();
    let start: { framing: CoverFraming; pointers: Map<number, { x: number; y: number }> } | null = null;

    const metrics = () => {
      const rect = el.getBoundingClientRect();
      const frame: Size = { width: el.offsetWidth, height: el.offsetHeight };
      const scale = frame.width > 0 ? rect.width / frame.width : 1;
      return { rect, frame, scale };
    };
    const local = (event: { clientX: number; clientY: number }) => {
      const { rect, scale } = metrics();
      return { x: (event.clientX - rect.left) / scale, y: (event.clientY - rect.top) / scale };
    };
    const restart = () => {
      start = { framing: latest.current.framing, pointers: new Map(pointers) };
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0 && event.pointerType === "mouse") return;
      if ((event.target as HTMLElement).closest("[data-cover-ui]")) return;
      event.preventDefault();
      el.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, local(event));
      el.dataset.dragging = "true";
      restart();
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!pointers.has(event.pointerId) || !start) return;
      pointers.set(event.pointerId, local(event));
      const { frame } = metrics();
      const { image, onChange } = latest.current;
      const ids = [...pointers.keys()];
      if (ids.length === 1) {
        const p0 = start.pointers.get(ids[0]);
        const p = pointers.get(ids[0])!;
        if (!p0) return;
        onChange(panFraming(start.framing, p.x - p0.x, p.y - p0.y, frame, image));
      } else if (ids.length >= 2) {
        const [a, b] = ids;
        const a0 = start.pointers.get(a);
        const b0 = start.pointers.get(b);
        const a1 = pointers.get(a)!;
        const b1 = pointers.get(b)!;
        if (!a0 || !b0) return;
        const d0 = Math.hypot(a0.x - b0.x, a0.y - b0.y) || 1;
        const d1 = Math.hypot(a1.x - b1.x, a1.y - b1.y);
        const mid0 = { x: (a0.x + b0.x) / 2, y: (a0.y + b0.y) / 2 };
        const mid1 = { x: (a1.x + b1.x) / 2, y: (a1.y + b1.y) / 2 };
        const zoomed = zoomFraming(start.framing, start.framing.zoom * (d1 / d0), frame, image, mid0);
        onChange(panFraming(zoomed, mid1.x - mid0.x, mid1.y - mid0.y, frame, image));
      }
    };

    const onPointerUp = (event: PointerEvent) => {
      if (!pointers.has(event.pointerId)) return;
      pointers.delete(event.pointerId);
      if (el.hasPointerCapture(event.pointerId)) el.releasePointerCapture(event.pointerId);
      if (pointers.size === 0) {
        start = null;
        delete el.dataset.dragging;
        latest.current.onCommit?.();
      } else {
        restart();
      }
    };

    let commitTimer = 0;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const { frame } = metrics();
      const { framing, image, onChange } = latest.current;
      const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
      const factor = Math.exp(-delta * 0.0015);
      onChange(zoomFraming(framing, framing.zoom * factor, frame, image, local(event)));
      window.clearTimeout(commitTimer);
      commitTimer = window.setTimeout(() => latest.current.onCommit?.(), 250);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const { frame } = metrics();
      const { framing, image, onChange, onCommit } = latest.current;
      const step = (event.shiftKey ? 0.1 : 0.02) * Math.min(frame.width, frame.height);
      let next: CoverFraming | null = null;
      switch (event.key) {
        case "ArrowLeft":
          next = panFraming(framing, step, 0, frame, image);
          break;
        case "ArrowRight":
          next = panFraming(framing, -step, 0, frame, image);
          break;
        case "ArrowUp":
          next = panFraming(framing, 0, step, frame, image);
          break;
        case "ArrowDown":
          next = panFraming(framing, 0, -step, frame, image);
          break;
        case "+":
        case "=":
          next = zoomFraming(framing, framing.zoom * 1.1, frame, image);
          break;
        case "-":
        case "_":
          next = zoomFraming(framing, framing.zoom / 1.1, frame, image);
          break;
        default:
          return;
      }
      event.preventDefault();
      onChange(next);
      onCommit?.();
    };

    el.addEventListener("pointerdown", onPointerDown);
    el.addEventListener("pointermove", onPointerMove);
    el.addEventListener("pointerup", onPointerUp);
    el.addEventListener("pointercancel", onPointerUp);
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(commitTimer);
      el.removeEventListener("pointerdown", onPointerDown);
      el.removeEventListener("pointermove", onPointerMove);
      el.removeEventListener("pointerup", onPointerUp);
      el.removeEventListener("pointercancel", onPointerUp);
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("keydown", onKeyDown);
      delete el.dataset.dragging;
    };
  }, [ref, options.enabled]);
}
