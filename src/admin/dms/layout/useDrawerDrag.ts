import { useEffect, useRef, type RefObject } from "react";

// Movement before it's clear which way the finger is going.
const SLOP = 8;
// The strip down the screen's left side a swipe opens the drawer from: the
// one tab swipes leave alone (useSwipeTabs).
const EDGE = 24;
// How the drawer settles once let go.
const SETTLE = "0.26s cubic-bezier(0.22, 1, 0.36, 1)";

interface DrawerDrag {
  // Phones, on a screen with the menu.
  enabled: boolean;
  // On screen and not closing.
  open: boolean;
  // The dimmed page behind, the drawer, and what holds both.
  root: RefObject<HTMLElement | null>;
  drawer: RefObject<HTMLElement | null>;
  overlay: RefObject<HTMLElement | null>;
  // Puts the drawer on screen before it returns (flushSync), so a swipe from
  // the edge can carry it in.
  onOpen: () => void;
  // Starts closing it (it leaves the screen a moment later).
  onClose: () => void;
}

// Phones: the menu drawer follows the finger. Open, it drags back out to the
// left, from the drawer or the dimmed page beside it; closed, a swipe in from
// the left edge pulls it out. Let go past halfway (or with a flick), it goes
// the rest of the way; otherwise it springs back.
export function useDrawerDrag(options: DrawerDrag) {
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  // Closed some other way (its X, the dimmed page, a menu item) after being
  // dragged: its closing animation is off, so it slides out from where it is.
  const open = options.open;
  useEffect(() => {
    if (open) return;
    const d = latest.current.drawer.current;
    const o = latest.current.overlay.current;
    if (!d || !o || !("placed" in d.dataset)) return;
    d.style.transition = `transform ${SETTLE}`;
    o.style.transition = `opacity ${SETTLE}`;
    d.style.transform = "translate3d(-100%, 0, 0)";
    o.style.opacity = "0";
  }, [open]);

  useEffect(() => {
    let start: { x: number; y: number } | null = null;
    // Closing an open drawer, or pulling out a closed one.
    let mode: "close" | "open" | null = null;
    let dragging = false;
    let width = 280;
    // The drawer's place: 0 open, -width closed.
    let offset = 0;
    let speed = 0; // px per ms, to the right
    let last = { x: 0, t: 0 };

    // Where the drawer is, the page behind dimmed to match. The opening and
    // closing animations hold their frames, which beat a transform, so
    // they're turned off for good: a drawer that's been dragged stays where
    // it's put until it closes (and unmounts).
    const place = (x: number, settle: boolean) => {
      const drawer = latest.current.drawer.current;
      const overlay = latest.current.overlay.current;
      if (!drawer || !overlay) return;
      drawer.dataset.placed = "";
      drawer.style.animation = "none";
      overlay.style.animation = "none";
      drawer.style.transition = settle ? `transform ${SETTLE}` : "none";
      overlay.style.transition = settle ? `opacity ${SETTLE}` : "none";
      drawer.style.transform = `translate3d(${x}px, 0, 0)`;
      overlay.style.opacity = String(Math.max(0, 1 + x / width));
    };

    const onStart = (e: TouchEvent, inDrawer: boolean) => {
      if (dragging) return;
      start = null;
      mode = null;
      const { enabled, open, drawer, root } = latest.current;
      if (!enabled || e.touches.length !== 1 || window.innerWidth >= 768) return;
      const touch = e.touches[0];
      if (open) {
        if (!inDrawer) return;
        // Moving the cursor or a selection in a field being typed in.
        const target = e.target as HTMLElement;
        if (target === document.activeElement && target.matches("input, textarea")) return;
        mode = "close";
      } else {
        // From the edge only, with nothing open over the page (a sheet or
        // dialog holds it still), and not while the drawer is still leaving.
        if (inDrawer || touch.clientX > EDGE || drawer.current || root.current) return;
        if (document.body.style.overflow === "hidden") return;
        mode = "open";
      }
      start = { x: touch.clientX, y: touch.clientY };
    };

    const onMove = (e: TouchEvent, inDrawer: boolean) => {
      if (!start || !mode) return;
      // A drag that opened the drawer started on the page, and stays there.
      if ((mode === "close") !== inDrawer) return;
      const { clientX, clientY } = e.touches[0];
      if (!dragging) {
        const dx = clientX - start.x;
        const dy = clientY - start.y;
        if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return;
        // Up and down (the menu scrolls), the wrong way, or already scrolling.
        const rightWay = mode === "close" ? dx < 0 : dx > 0;
        if (Math.abs(dx) <= Math.abs(dy) || !rightWay || !e.cancelable) {
          start = null;
          return;
        }
        if (mode === "open") {
          latest.current.onOpen();
          const drawer = latest.current.drawer.current;
          if (!drawer) {
            start = null;
            return;
          }
          // Its rows are there at once, not drifting in one by one.
          drawer.dataset.dragged = "";
        }
        dragging = true;
        width = latest.current.drawer.current?.offsetWidth || 280;
        // From the drawer's place now (open, or just off the edge), so it
        // doesn't jump.
        offset = mode === "open" ? -width : 0;
        start.x = clientX - offset;
        speed = 0;
        last = { x: clientX, t: e.timeStamp };
      }
      // The finger is the drawer's now: no scrolling, no tab swipe.
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      const elapsed = e.timeStamp - last.t;
      if (elapsed > 0) speed = (clientX - last.x) / elapsed;
      last = { x: clientX, t: e.timeStamp };
      offset = Math.min(0, Math.max(-width, clientX - start.x));
      place(offset, false);
    };

    const onEnd = (e: TouchEvent, inDrawer: boolean) => {
      if ((mode === "close") !== inDrawer) return;
      start = null;
      if (!dragging) return;
      dragging = false;
      // Held still before letting go: not a flick.
      if (e.timeStamp - last.t > 80) speed = 0;
      const flick = Math.abs(speed) > 0.4;
      const open = e.type === "touchend" && (flick ? speed > 0 : offset > -width / 2);
      place(open ? 0 : -width, true);
      if (!open) latest.current.onClose();
    };

    // On the page: swipes in from the edge.
    const pageStart = (e: TouchEvent) => onStart(e, false);
    const pageMove = (e: TouchEvent) => onMove(e, false);
    const pageEnd = (e: TouchEvent) => onEnd(e, false);
    document.addEventListener("touchstart", pageStart, { passive: true });
    document.addEventListener("touchmove", pageMove, { passive: false });
    document.addEventListener("touchend", pageEnd, { passive: true });
    document.addEventListener("touchcancel", pageEnd, { passive: true });

    // On the open drawer and the page dimmed beside it, which stop here: the
    // page's own swipes (tabs, pull to refresh) never see them.
    const inStart = (e: TouchEvent) => {
      onStart(e, true);
      e.stopPropagation();
    };
    const inMove = (e: TouchEvent) => onMove(e, true);
    const inEnd = (e: TouchEvent) => {
      onEnd(e, true);
      e.stopPropagation();
    };
    let attached: HTMLElement | null = null;
    const attach = () => {
      const root = latest.current.root.current;
      if (root === attached) return;
      if (attached) detach();
      if (!root) return;
      root.addEventListener("touchstart", inStart, { passive: true });
      root.addEventListener("touchmove", inMove, { passive: false });
      root.addEventListener("touchend", inEnd, { passive: true });
      root.addEventListener("touchcancel", inEnd, { passive: true });
      attached = root;
    };
    const detach = () => {
      if (!attached) return;
      attached.removeEventListener("touchstart", inStart);
      attached.removeEventListener("touchmove", inMove);
      attached.removeEventListener("touchend", inEnd);
      attached.removeEventListener("touchcancel", inEnd);
      attached = null;
    };
    // The drawer comes and goes: it's looked for again as each touch starts
    // (capture, so before its own listeners would run).
    const find = () => attach();
    document.addEventListener("touchstart", find, { passive: true, capture: true });
    attach();

    return () => {
      document.removeEventListener("touchstart", pageStart);
      document.removeEventListener("touchmove", pageMove);
      document.removeEventListener("touchend", pageEnd);
      document.removeEventListener("touchcancel", pageEnd);
      document.removeEventListener("touchstart", find, { capture: true });
      detach();
    };
  }, []);
}
