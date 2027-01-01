import { useEffect, useState, type RefObject } from "react";

// The height of the page's pinned tab bar (.cricket-match-tabs), if it has
// one, kept up to date as it resizes: for what pins itself under the bar,
// through --cv-page-tabs-h (cricket.css). Whole pixels: a fractional sticky
// offset jitters while scrolling on phones. 0 when the page has no tab bar.
export function usePageTabsHeight() {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const tabs = document.querySelector<HTMLElement>(".cricket-match-tabs");
    if (!tabs) return;
    const measure = () => setHeight(Math.floor(tabs.getBoundingClientRect().height));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(tabs);
    return () => observer.disconnect();
  }, []);
  return height;
}

// Whether a bar that pins itself (position: sticky) is pinned now: scrolled
// up to its `top`, with what it sits in carried on up past it. For chips
// whose background runs to the screen's edges once pinned (.is-tabs-stuck,
// .is-pinned in cricket.css), so what scrolls under them doesn't show at the
// sides. The bar is `ref`'s element, or the one in it `selector` finds.
export function usePinned(ref: RefObject<HTMLElement | null>, selector?: string) {
  const [pinned, setPinned] = useState(false);
  useEffect(() => {
    const bar = selector ? ref.current?.querySelector<HTMLElement>(selector) : ref.current;
    const box = bar?.parentElement;
    if (!bar || !box) return;
    const check = () => {
      const style = getComputedStyle(bar);
      // Not pinned at all where nothing makes it sticky.
      const pinAt = parseFloat(style.top) || 0;
      setPinned(
        style.position === "sticky" &&
          bar.getBoundingClientRect().top <= pinAt + 1 &&
          box.getBoundingClientRect().top < pinAt,
      );
    };
    check();
    document.addEventListener("scroll", check, { capture: true, passive: true });
    window.addEventListener("resize", check);
    return () => {
      document.removeEventListener("scroll", check, { capture: true });
      window.removeEventListener("resize", check);
    };
  }, [ref, selector]);
  return pinned;
}
