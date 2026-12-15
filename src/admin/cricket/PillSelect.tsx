import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { useScrollLock } from "../../app-shell/scrollLock";

// The tallest the menu gets (its CSS max-height too).
const MENU_MAX = 280;

// A compact pill-shaped dropdown in the app's own colours — a native
// <select> opens the OS's list (blue highlight, light even in dark mode).
// Keyboard: arrows / Home / End move, Enter or Space picks, Escape closes.
export function PillSelect<T extends string>({
  value,
  options,
  onChange,
  label,
  className = "",
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  // Accessible name of the control, e.g. "Leaderboard".
  label: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  // The menu hangs from the pill's right edge; a pill near the left of the
  // screen flips it to hang from the left so it isn't cut off.
  const [alignLeft, setAlignLeft] = useState(false);
  // Where the menu opens: above the pill when there isn't room for it below
  // (in the window, or the sheet or list it scrolls in) and there's more
  // above, and how tall it may be there.
  const [place, setPlace] = useState<{ up: boolean; maxHeight: number; fits: boolean } | null>(null);
  const menu = useRef<HTMLUListElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value));

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  useLayoutEffect(() => {
    if (!open) {
      setAlignLeft(false);
      return;
    }
    if (!alignLeft && (menu.current?.getBoundingClientRect().left ?? 0) < 8) setAlignLeft(true);
  }, [open, alignLeft]);

  // Measured before the open menu is painted, so it never shows in the wrong
  // place first.
  useLayoutEffect(() => {
    if (!open) return;
    const list = menu.current;
    const pill = button.current;
    if (!list || !pill) return;
    let top = 0;
    let bottom = window.innerHeight;
    // <body> clips to the window, not to its own (maybe short) box.
    for (let el = root.current?.parentElement; el && el !== document.body; el = el.parentElement) {
      const { overflowY } = getComputedStyle(el);
      if (overflowY === "visible") continue;
      const box = el.getBoundingClientRect();
      top = Math.max(top, box.top);
      bottom = Math.min(bottom, box.bottom);
    }
    const at = pill.getBoundingClientRect();
    const gap = 6 + 8;
    const below = bottom - at.bottom - gap;
    const above = at.top - top - gap;
    const wanted = Math.min(MENU_MAX, list.scrollHeight);
    const up = below < wanted && above > below;
    const room = up ? above : below;
    setPlace({ up, maxHeight: Math.max(120, Math.min(MENU_MAX, room)), fits: room >= Math.min(120, wanted) });
  }, [open]);

  // What's behind stays still, unless the menu is cut off in a short sheet:
  // then scrolling the sheet is the way to the rest of it.
  useScrollLock(open && place?.fits === true, root);

  // Opened on the chosen option: the list scrolled to put it in the middle
  // (once its height is settled above).
  useLayoutEffect(() => {
    const list = menu.current;
    if (!open || !place || !list) return;
    const chosen = list.children[selectedIndex] as HTMLElement | undefined;
    if (chosen) list.scrollTop = chosen.offsetTop - (list.clientHeight - chosen.offsetHeight) / 2;
    // Only when it opens, not as the highlight moves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, place]);

  function show() {
    setActive(selectedIndex);
    setOpen(true);
  }

  function pick(index: number) {
    onChange(options[index].value);
    setOpen(false);
    button.current?.focus();
  }

  function onKeyDown(e: KeyboardEvent) {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        show();
      }
      return;
    }
    const last = options.length - 1;
    const moves: Record<string, number> = {
      ArrowDown: Math.min(active + 1, last),
      ArrowUp: Math.max(active - 1, 0),
      Home: 0,
      End: last,
    };
    if (e.key in moves) {
      e.preventDefault();
      setActive(moves[e.key]);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      pick(active);
    } else if (e.key === "Escape" || e.key === "Tab") {
      setOpen(false);
    }
  }

  return (
    <div ref={root} className={`cricket-pill-select ${open ? "is-open" : ""} ${className}`.trim()}>
      <button
        ref={button}
        type="button"
        className="cricket-pill-select-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`${label}: ${options[selectedIndex]?.label ?? ""}`}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
      >
        <span className="cricket-pill-select-value">{options[selectedIndex]?.label}</span>
        <i className="fa-solid fa-chevron-down" aria-hidden="true"></i>
      </button>
      {open && (
        <ul
          ref={menu}
          id={listId}
          role="listbox"
          aria-label={label}
          className={`cricket-pill-select-menu ${alignLeft ? "is-left" : ""} ${place?.up ? "is-up" : ""}`.trim()}
          style={place ? { maxHeight: place.maxHeight } : undefined}
        >
          {options.map((option, index) => (
            <li
              key={option.value}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === selectedIndex}
              className={`${index === active ? "is-active" : ""} ${index === selectedIndex ? "is-selected" : ""}`.trim()}
              onPointerEnter={() => setActive(index)}
              onClick={() => pick(index)}
            >
              <span title={option.label}>{option.label}</span>
              {index === selectedIndex && <i className="fa-solid fa-check" aria-hidden="true"></i>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
