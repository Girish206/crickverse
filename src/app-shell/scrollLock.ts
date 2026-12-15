import { useLayoutEffect, type RefObject } from "react";

// Whatever opens over a page (a sheet, a popover, a dropdown) holds what's
// behind it still. Locks are counted, so with one open on top of another the
// page only moves again once the last one has closed, in whatever order.
//
// The page is locked with <body style="overflow: hidden">, which
// PullToRefresh checks too.

type Held = { count: number; release: () => void };
const held = new Map<HTMLElement, Held>();

function hold(el: HTMLElement, keepGutter: boolean) {
  const current = held.get(el);
  if (current) {
    current.count++;
    return;
  }
  // The page's scrollbar belongs to <html>.
  const gutterOf = el === document.body ? document.documentElement : el;
  const overflow = el.style.overflow;
  const gutter = gutterOf.style.scrollbarGutter;
  // The scrollbar's space stays, so nothing shifts sideways (desktop).
  if (keepGutter) gutterOf.style.scrollbarGutter = "stable";
  el.style.overflow = "hidden";
  held.set(el, {
    count: 1,
    release: () => {
      el.style.overflow = overflow;
      gutterOf.style.scrollbarGutter = gutter;
    },
  });
}

function letGo(el: HTMLElement) {
  const current = held.get(el);
  if (!current || --current.count > 0) return;
  held.delete(el);
  current.release();
}

// The boxes around `anchor` that can scroll (a sheet's body, a long list).
function scrollersAround(anchor: HTMLElement) {
  const found: HTMLElement[] = [];
  for (let el = anchor.parentElement; el && el !== document.body; el = el.parentElement) {
    if (el.scrollHeight <= el.clientHeight) continue;
    const { overflowY } = getComputedStyle(el);
    if (overflowY === "auto" || overflowY === "scroll" || held.has(el)) found.push(el);
  }
  return found;
}

// Holds the page; with an `anchor` (the field or button a dropdown hangs
// from), also whatever the anchor scrolls in. Returns the undo.
export function lockScroll(anchor?: HTMLElement | null) {
  const pageHasBar = window.innerWidth > document.documentElement.clientWidth;
  const boxes = anchor ? scrollersAround(anchor) : [];
  // A sheet's backdrop covers the scrollbar's space, so only a dropdown keeps it.
  hold(document.body, Boolean(anchor) && pageHasBar);
  boxes.forEach((el) => hold(el, true));
  let done = false;
  return () => {
    if (done) return;
    done = true;
    boxes.forEach(letGo);
    letGo(document.body);
  };
}

// Locked while `active` (and the component is on screen).
export function useScrollLock(active = true, anchor?: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    if (active) return lockScroll(anchor?.current);
  }, [active, anchor]);
}
