import { useEffect, useState } from "react";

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
