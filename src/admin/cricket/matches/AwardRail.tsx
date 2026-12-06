import { Children, useLayoutEffect, useRef, useState, type ReactNode } from "react";

// How small the cards beside the middle one get (a card's width away).
const SMALLEST = 0.86;

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// A row of cards swiped like the badge rails: it snaps each card to the
// middle, the one there full size (and marked .is-active), the rest smaller
// and fainter the further they sit from it (each card's --s). Tapping a side
// card brings it to the middle instead of following a link on it.
function useCardRail<T extends HTMLElement>(onActive: (index: number, swiped: boolean) => void) {
  const ref = useRef<T>(null);
  const report = useRef(onActive);
  report.current = onActive;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    const cards = () => Array.from(el.children) as HTMLElement[];
    // offsetLeft / offsetWidth (the row is the cards' offset parent), not the
    // on-screen box, which the scale shrinks.
    const middleOf = (card: HTMLElement) => card.offsetLeft + card.offsetWidth / 2;
    const measure = () => {
      const middle = el.scrollLeft + el.clientWidth / 2;
      let nearest: HTMLElement | null = null;
      let best = Infinity;
      for (const card of cards()) {
        const d = Math.abs(middleOf(card) - middle);
        card.style.setProperty("--s", (1 - (1 - SMALLEST) * Math.min(1, d / (card.offsetWidth || 1))).toFixed(3));
        if (d < best) {
          best = d;
          nearest = card;
        }
      }
      for (const card of cards()) card.classList.toggle("is-active", card === nearest);
      report.current(nearest ? cards().indexOf(nearest) : 0, el.scrollLeft > 8);
    };
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    const onClick = (event: MouseEvent) => {
      const card = cards().find((c) => c.contains(event.target as Node));
      if (!card || card.classList.contains("is-active")) return;
      event.preventDefault();
      event.stopPropagation();
      el.scrollTo({ left: middleOf(card) - el.clientWidth / 2, behavior: reducedMotion() ? "auto" : "smooth" });
    };
    measure();
    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("click", onClick, true);
    const resize = new ResizeObserver(measure);
    resize.observe(el);
    const added = new MutationObserver(measure);
    added.observe(el, { childList: true });
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("click", onClick, true);
      resize.disconnect();
      added.disconnect();
    };
  }, []);
  return ref;
}

// The award cards' swipe row (Heroes of the match / tournament). Below it,
// a dot per card (tap one to go there); until the row is first swiped, the
// dots read "Swipe for more" on a touch screen, and the cards give a little
// nudge sideways once they come into view. With a mouse, arrows either side
// step through the cards.
export function AwardRail({ children }: { children: ReactNode }) {
  const count = Children.toArray(children).length;
  const [active, setActive] = useState(0);
  const [swiped, setSwiped] = useState(false);
  const ref = useCardRail<HTMLDivElement>((index, moved) => {
    setActive(index);
    if (moved) setSwiped(true);
  });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || count < 2 || swiped || reducedMotion() || typeof IntersectionObserver === "undefined") return;
    let timer = 0;
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        seen.disconnect();
        timer = window.setTimeout(() => el.classList.add("is-nudging"), 400);
      },
      { threshold: 0.6 }
    );
    seen.observe(el);
    const stop = () => el.classList.remove("is-nudging");
    el.addEventListener("animationend", stop);
    el.addEventListener("touchstart", stop, { passive: true });
    return () => {
      seen.disconnect();
      clearTimeout(timer);
      el.removeEventListener("animationend", stop);
      el.removeEventListener("touchstart", stop);
    };
  }, [count]); // eslint-disable-line react-hooks/exhaustive-deps -- once per rail

  const go = (index: number) => {
    const el = ref.current;
    const card = el?.children[index] as HTMLElement | undefined;
    if (!el || !card) return;
    el.classList.remove("is-nudging");
    el.scrollTo({ left: card.offsetLeft + card.offsetWidth / 2 - el.clientWidth / 2, behavior: reducedMotion() ? "auto" : "smooth" });
  };

  return (
    <>
      <div className="cricket-award-rail-wrap">
        <div ref={ref} className="cricket-award-grid cricket-award-rail" data-no-swipe>
          {children}
        </div>
        {count > 1 && (
          <>
            <button
              type="button"
              className="cricket-award-rail-arrow is-prev"
              aria-label="Previous"
              disabled={active === 0}
              onClick={() => go(active - 1)}
            >
              <i className="fa-solid fa-chevron-left" aria-hidden="true"></i>
            </button>
            <button
              type="button"
              className="cricket-award-rail-arrow is-next"
              aria-label="Next"
              disabled={active === count - 1}
              onClick={() => go(active + 1)}
            >
              <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
            </button>
          </>
        )}
      </div>
      {count > 1 && (
        <div className={`cricket-award-rail-hint ${swiped ? "is-swiped" : ""}`}>
          <span className="cricket-award-rail-dots">
            {Array.from({ length: count }, (_, i) => (
              <button
                key={i}
                type="button"
                className={i === active ? "is-active" : ""}
                aria-label={`Card ${i + 1} of ${count}`}
                aria-current={i === active}
                onClick={() => go(i)}
              />
            ))}
          </span>
          <span className="cricket-award-rail-cue" aria-hidden="true">
            Swipe for more <i className="fa-solid fa-chevron-right"></i>
          </span>
        </div>
      )}
    </>
  );
}
