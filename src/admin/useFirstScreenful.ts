import { useEffect, useState } from "react";

// A long list of cards on a page that has just opened (a bottom tab, say):
// the first screenful is drawn at once and the rest just after the page has
// shown, so opening it doesn't wait on every card. Returns how many to draw.
const FIRST = 8;

export function useFirstScreenful() {
  const [all, setAll] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    // After the next paint: a frame, then a task.
    const frame = requestAnimationFrame(() => {
      timer = setTimeout(() => setAll(true), 0);
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, []);
  return all ? Infinity : FIRST;
}
