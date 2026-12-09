import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type WheelEvent } from "react";
import { createPortal } from "react-dom";

// How far in a pinch, the wheel or a double tap can zoom.
const MAX_SCALE = 5;
const DOUBLE_TAP_SCALE = 2.5;
// Two taps this close in time and place are a double tap.
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_PX = 30;
// A finger that moves further than this is a drag, not a tap.
const TAP_SLOP_PX = 6;

// The image's zoom (s) and pan (x, y, px), from its top-left corner.
type View = { s: number; x: number; y: number };
const FIT: View = { s: 1, x: 0, y: 0 };
type Point = { x: number; y: number };
type Gesture =
  | { kind: "pinch"; start: View; from: Point; dist: number }
  | { kind: "pan"; start: View; from: Point }
  | { kind: "swipe"; from: Point };

const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

// A photo, logo or banner shown over everything (sheets included), with
// what it is along the top. A logo (`round`) shows as a large rounded
// square, uncropped; a player's photo (`photo`) as big as the screen allows;
// a banner full width. Any of them zooms: pinch, double tap, or the mouse
// wheel / double click, then drag to look around. Tap the backdrop, swipe
// down or press Escape to close (when zoomed in, a tap outside zooms out).
export function ImageViewer({
  src,
  alt,
  title,
  subtitle,
  round = false,
  photo = false,
  onClose,
}: {
  src: string;
  alt: string;
  // Whose it is and what it is, e.g. "Rahul S" / "Profile photo".
  title?: string;
  subtitle?: string;
  round?: boolean;
  // A player's photo: as big as the screen allows, in its own shape (the
  // full height, or the full width when it's wider than the screen), no
  // white around it.
  photo?: boolean;
  onClose: () => void;
}) {
  // A photo wider than the space for it fills the width instead of the height.
  const [wide, setWide] = useState(false);
  const [view, setView] = useState<View>(FIT);
  const viewRef = useRef(view);
  viewRef.current = view;
  // Fingers down and moving: the image follows them with no easing.
  const [moving, setMoving] = useState(false);
  const [dragY, setDragY] = useState(0);
  const img = useRef<HTMLImageElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<Gesture | null>(null);
  // Set once a finger has moved, so the tap (click) that ends it is ignored.
  const moved = useRef(false);
  const lastTap = useRef<{ at: number; x: number; y: number } | null>(null);
  const touch = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;
  const zoomed = view.s > 1;

  useEffect(() => {
    // Captured first and stopped, so Escape doesn't also close a sheet
    // underneath.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      onClose();
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey, true);
    };
  }, [onClose]);

  // Kept within reach: no smaller than fitting the screen, no bigger than
  // MAX_SCALE, and never panned so far that the image leaves its own box.
  function clamp(v: View): View {
    const el = img.current;
    if (!el || v.s <= 1.02) return FIT;
    const s = Math.min(MAX_SCALE, v.s);
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    return { s, x: Math.min(0, Math.max(w * (1 - s), v.x)), y: Math.min(0, Math.max(h * (1 - s), v.y)) };
  }

  // Zoomed to `s`, with the point of the image that was under `from` (when
  // the view was `start`) now under `to`.
  function zoomTo(start: View, from: Point, to: Point, s: number): View {
    const rect = img.current!.getBoundingClientRect();
    // Where the image's box sits on screen with no zoom or pan.
    const left = rect.left - viewRef.current.x;
    const top = rect.top - viewRef.current.y;
    const k = s / start.s;
    return {
      s,
      x: to.x - left - k * (from.x - left - start.x),
      y: to.y - top - k * (from.y - top - start.y),
    };
  }

  // Double tap / double click: in on that spot, or back out.
  function toggleZoom(at: Point) {
    const current = viewRef.current;
    setView(current.s > 1 ? FIT : clamp(zoomTo(current, at, at, DOUBLE_TAP_SCALE)));
  }

  const onPointerDown = (e: PointerEvent) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const points = [...pointers.current.values()];
    if (points.length === 1) moved.current = false;
    if (points.length === 2) {
      setDragY(0);
      gesture.current = { kind: "pinch", start: viewRef.current, from: midpoint(points[0], points[1]), dist: distance(points[0], points[1]) };
      setMoving(true);
    } else if (points.length === 1) {
      const from = { x: e.clientX, y: e.clientY };
      if (viewRef.current.s > 1) gesture.current = { kind: "pan", start: viewRef.current, from };
      // Swipe down to close: a finger only, not the mouse.
      else gesture.current = e.pointerType === "mouse" ? null : { kind: "swipe", from };
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (!g) return;
    if (g.kind === "pinch") {
      const points = [...pointers.current.values()];
      if (points.length < 2) return;
      moved.current = true;
      const s = Math.min(MAX_SCALE, Math.max(1, g.start.s * (distance(points[0], points[1]) / Math.max(1, g.dist))));
      setView(zoomTo(g.start, g.from, midpoint(points[0], points[1]), s));
      return;
    }
    const dx = e.clientX - g.from.x;
    const dy = e.clientY - g.from.y;
    if (!moved.current && Math.hypot(dx, dy) < TAP_SLOP_PX) return;
    moved.current = true;
    if (g.kind === "pan") {
      setMoving(true);
      setView(clamp({ s: g.start.s, x: g.start.x + dx, y: g.start.y + dy }));
    } else {
      setDragY(Math.max(0, dy));
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    if (!pointers.current.delete(e.pointerId)) return;
    const g = gesture.current;
    const left = [...pointers.current.values()];
    if (g?.kind === "pinch") {
      // One finger still down: it carries on panning from here.
      gesture.current = left.length === 1 ? { kind: "pan", start: clamp(viewRef.current), from: left[0] } : null;
      setView((v) => clamp(v));
      if (left.length === 0) setMoving(false);
      return;
    }
    if (left.length > 0) return;
    gesture.current = null;
    setMoving(false);
    if (g?.kind === "swipe" && dragY > 0) {
      if (dragY > 110) onClose();
      else setDragY(0);
      return;
    }
    // A finger tap, not a drag: a second one close by is a double tap.
    if (e.pointerType !== "mouse" && !moved.current && img.current?.contains(e.target as Node)) {
      const now = Date.now();
      const prev = lastTap.current;
      if (prev && now - prev.at < DOUBLE_TAP_MS && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < DOUBLE_TAP_PX) {
        lastTap.current = null;
        toggleZoom({ x: e.clientX, y: e.clientY });
      } else {
        lastTap.current = { at: now, x: e.clientX, y: e.clientY };
      }
    }
  };

  const onWheel = (e: WheelEvent) => {
    if (!img.current) return;
    const current = viewRef.current;
    const s = Math.min(MAX_SCALE, Math.max(1, current.s * Math.exp(-e.deltaY * 0.002)));
    const at = { x: e.clientX, y: e.clientY };
    setView(clamp(zoomTo(current, at, at, s)));
  };

  return createPortal(
    <div
      className="cricket-image-viewer"
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      style={dragY ? ({ "--viewer-drag": `${dragY}px`, "--viewer-fade": Math.max(0.3, 1 - dragY / 400) } as CSSProperties) : undefined}
      onClick={(e) => {
        e.stopPropagation();
        // The end of a drag, pinch or swipe isn't a tap.
        if (moved.current) {
          moved.current = false;
          return;
        }
        // Zoomed in, a tap outside the image zooms back out first.
        if (viewRef.current.s > 1) setView(FIT);
        else onClose();
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onWheel={onWheel}
    >
      <header className="cricket-image-viewer-bar">
        <span className="cricket-image-viewer-caption">
          {title && <strong>{title}</strong>}
          {subtitle && <small>{subtitle}</small>}
        </span>
        <button
          type="button"
          className="cricket-image-viewer-close"
          aria-label="Close"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
        >
          <i className="fa-solid fa-xmark" aria-hidden="true"></i>
        </button>
      </header>
      <div className="cricket-image-viewer-stage">
        <img
          ref={img}
          src={src}
          alt={alt}
          className={[photo ? `is-photo${wide ? " is-wide" : ""}` : round ? "is-round" : "", zoomed ? "is-zoomed" : ""].filter(Boolean).join(" ") || undefined}
          draggable={false}
          style={{
            transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})`,
            transition: moving ? "none" : "transform 0.2s ease",
          }}
          onLoad={(e) => {
            if (!photo) return;
            const el = e.currentTarget;
            const stage = el.parentElement!;
            // The space inside the stage's padding.
            const pad = getComputedStyle(stage);
            const w = stage.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight);
            const h = stage.clientHeight - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom);
            const room = w / Math.max(1, h);
            setWide(el.naturalWidth / Math.max(1, el.naturalHeight) > room);
          }}
          // A tap on the image itself leaves the viewer open.
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => {
            e.stopPropagation();
            toggleZoom({ x: e.clientX, y: e.clientY });
          }}
        />
      </div>
      <p className="cricket-image-viewer-hint">
        {zoomed
          ? touch
            ? "Double-tap to zoom out"
            : "Double-click to zoom out"
          : touch
            ? "Pinch or double-tap to zoom"
            : "Scroll or double-click to zoom"}
      </p>
    </div>,
    document.body,
  );
}

// Props that make an element open the viewer on click / Enter, without the
// click reaching a card or row it sits in.
export function viewerTrigger(open: () => void) {
  return {
    role: "button",
    tabIndex: 0,
    onClick: (e: React.MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
      open();
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key !== "Enter") return;
      e.stopPropagation();
      open();
    },
  };
}
