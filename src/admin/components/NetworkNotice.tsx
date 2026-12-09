import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useNetworkState } from "../../api/slowNetwork";

// A thin strip at the bottom of the screen, under the bottom menu or the
// scorer's card (which move up for it), or just above an action bar, that
// says what the connection is
// doing, so a slow or missing connection never just looks like the app has
// stuck: "slow, please wait" while requests are taking long, "no internet"
// while offline, and "back online" for a moment after either. Styled in
// AppToaster.css (.cv-net-strip). Mounted once beside the toaster.

const BACK_MS = 2_000;

const TEXT = {
  slow: "Internet is slow — please wait…",
  offline: "No internet",
  back: "Back online",
} as const;

// Said offline only while the scoring pad is on screen.
const OFFLINE_SCORING = "No internet · scoring is kept on this phone";

type Shown = keyof typeof TEXT;

// How many scoring pads are on screen (LiveScorer registers itself with
// useScoringOnScreen), so the offline text can mention scoring only there.
let scorers = 0;
const listeners = new Set<() => void>();
function setScorers(next: number) {
  scorers = next;
  listeners.forEach((fn) => fn());
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function useScoringOnScreen() {
  useEffect(() => {
    setScorers(scorers + 1);
    return () => setScorers(scorers - 1);
  }, []);
}

// Where the bars fixed to the bottom start (the menu, the scorer's pad, an
// action bar, the pinned score; it differs from page to page), as a distance
// from the bottom of the screen, so the strip sits just above them.
const BOTTOM_BARS = ".cricket-action-bar, .cv-pinned-score";

// The bottom menu or the scorer's card, when one is on the bottom of the
// screen: the strip goes under it.
function liftedBarShown() {
  for (const el of document.querySelectorAll<HTMLElement>(".cv-bottom-nav, .cricket-scorer-dock")) {
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") continue;
    if (style.position !== "fixed" && style.position !== "sticky") continue;
    const rect = el.getBoundingClientRect();
    if (rect.height > 0 && rect.bottom >= window.innerHeight - 2) return true;
  }
  return false;
}

function bottomBarsHeight() {
  let top = window.innerHeight;
  for (const el of document.querySelectorAll<HTMLElement>(BOTTOM_BARS)) {
    const style = getComputedStyle(el);
    if (style.position !== "fixed" || style.display === "none" || style.visibility === "hidden") continue;
    const rect = el.getBoundingClientRect();
    if (rect.height > 0 && rect.bottom >= window.innerHeight - 2) top = Math.min(top, rect.top);
  }
  return window.innerHeight - top;
}

export function NetworkNotice() {
  const state = useNetworkState();
  const scoring = useSyncExternalStore(subscribe, () => scorers > 0);
  const strip = useRef<HTMLDivElement>(null);
  // "Back online" shows for a moment after the connection was slow or gone.
  const [seen, setSeen] = useState(state);
  const [hadTrouble, setHadTrouble] = useState(false);
  const [back, setBack] = useState(false);
  if (state !== seen) {
    setSeen(state);
    if (state !== "ok") {
      setHadTrouble(true);
      setBack(false);
    } else if (hadTrouble) {
      setHadTrouble(false);
      setBack(true);
    }
  }
  useEffect(() => {
    if (!back) return;
    const timer = setTimeout(() => setBack(false), BACK_MS);
    return () => clearTimeout(timer);
  }, [back]);

  const shown: Shown | null = state !== "ok" ? state : back ? "back" : null;
  // Kept while it slides away, so the text doesn't vanish mid-slide.
  const [last, setLast] = useState<Shown>("slow");
  if (shown && shown !== last) setLast(shown);
  const kind = shown ?? last;

  // Placed when it first shows: under the bottom menu or the scorer's card,
  // which move up for it (AppToaster.css, :root.has-net-strip); else above
  // the other bottom bars; else at the bottom, clear of the gesture bar.
  // Kept as it is from one message to the next (slow, then offline), not
  // measured again: the lifted bar is no longer at the bottom by then, so it
  // would be missed and the strip would cover it.
  const showing = shown !== null;
  useLayoutEffect(() => {
    const el = strip.current;
    const root = document.documentElement;
    if (!showing || !el) {
      root.classList.remove("has-net-strip");
      return;
    }
    const underBar = liftedBarShown();
    const above = underBar ? 0 : bottomBarsHeight();
    el.classList.toggle("is-under-nav", underBar);
    el.style.bottom = above > 0 ? `${above}px` : "";
    root.classList.toggle("has-net-strip", underBar);
  }, [showing]);
  useEffect(() => () => document.documentElement.classList.remove("has-net-strip"), []);

  return createPortal(
    <div
      ref={strip}
      className={`cv-net-strip is-${kind}${shown ? " is-shown" : ""}`}
      role="status"
      aria-live="polite"
      aria-hidden={!shown}
    >
      {kind === "slow" && <span className="cv-net-strip-spin" aria-hidden="true"></span>}
      {kind === "offline" && <i className="fa-solid fa-wifi" aria-hidden="true"></i>}
      {kind === "back" && <i className="fa-solid fa-check" aria-hidden="true"></i>}
      <span>{kind === "offline" && scoring ? OFFLINE_SCORING : TEXT[kind]}</span>
    </div>,
    document.body,
  );
}
