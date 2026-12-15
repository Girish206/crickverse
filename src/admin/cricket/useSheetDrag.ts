import { useEffect, useRef, type RefObject } from "react";

// Movement before it's clear which way the finger is going.
const SLOP = 6;

// Phones: a sheet follows a finger pulling it down, from its handle, title or
// content, and closes when let go far enough down (or with a flick). Content
// that's scrolled down scrolls back to its top first.
//
// `close` returns false when the sheet stays open after all (its content
// stepped in), and the sheet goes back up.
export function useSheetDrag(sheetRef: RefObject<HTMLElement | null>, close: () => boolean) {
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });

  useEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    let start: { x: number; y: number } | null = null;
    let dragging = false;
    let distance = 0;
    let speed = 0; // px per ms, downwards
    let last = { y: 0, t: 0 };

    const place = (y: string, transition: string) => {
      // The opening animation holds its last frame, which beats a transform.
      sheet.style.animation = "none";
      sheet.style.transition = transition;
      sheet.style.transform = `translateY(${y})`;
    };

    const onStart = (e: TouchEvent) => {
      if (dragging) return;
      start = null;
      if (e.touches.length !== 1 || window.innerWidth >= 768 || sheet.classList.contains("is-closing")) return;
      const target = e.target as HTMLElement;
      // Moving the cursor or a selection in the field being typed in.
      if (target === document.activeElement && target.matches("input, textarea")) return;
      for (let el: HTMLElement | null = target; el && el !== sheet; el = el.parentElement) {
        // Scrolled down, held still by an open dropdown, or with drags of its own.
        if (el.scrollTop > 0 || el.style.overflow === "hidden" || getComputedStyle(el).touchAction === "none") return;
      }
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    };

    const onMove = (e: TouchEvent) => {
      if (!start) return;
      const { clientX, clientY } = e.touches[0];
      const dy = clientY - start.y;
      if (!dragging) {
        const dx = Math.abs(clientX - start.x);
        if (dx < SLOP && Math.abs(dy) < SLOP) return;
        // Up, sideways (a row of cards, a tab swipe), or already scrolling.
        if (dy <= dx || !e.cancelable) {
          start = null;
          return;
        }
        dragging = true;
        // From here, so the sheet doesn't jump.
        start.y = clientY;
        distance = 0;
        speed = 0;
        last = { y: clientY, t: e.timeStamp };
      }
      // The finger is the sheet's now: no scrolling, and no tab swipe.
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      const elapsed = e.timeStamp - last.t;
      if (elapsed > 0) speed = (clientY - last.y) / elapsed;
      last = { y: clientY, t: e.timeStamp };
      distance = Math.max(0, clientY - start.y);
      place(`${distance}px`, "none");
    };

    const onEnd = (e: TouchEvent) => {
      start = null;
      if (!dragging) return;
      dragging = false;
      // Held still before letting go: not a flick.
      if (e.timeStamp - last.t > 80) speed = 0;
      const far = distance > Math.min(140, sheet.offsetHeight * 0.35);
      const flick = distance > 24 && speed > 0.5;
      const back = speed < -0.3;
      if (e.type === "touchend" && (far || flick) && !back && closeRef.current()) {
        place("100%", "transform 0.2s ease-out");
      } else {
        place("0", "transform 0.24s cubic-bezier(0.16, 1, 0.3, 1)");
      }
    };

    sheet.addEventListener("touchstart", onStart, { passive: true });
    sheet.addEventListener("touchmove", onMove, { passive: false });
    sheet.addEventListener("touchend", onEnd, { passive: true });
    sheet.addEventListener("touchcancel", onEnd, { passive: true });
    return () => {
      sheet.removeEventListener("touchstart", onStart);
      sheet.removeEventListener("touchmove", onMove);
      sheet.removeEventListener("touchend", onEnd);
      sheet.removeEventListener("touchcancel", onEnd);
    };
  }, [sheetRef]);
}
