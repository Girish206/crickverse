import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useCricketPlayerBadges } from "../../../api/hooks/cricket/useCricketPlayers";
import { Loader } from "../../components/Loader";
import { BottomSheet } from "../BottomSheet";
import { LoadProblem } from "../LoadProblem";
import { BadgeMedal, CategoryCrest, type MedalSize } from "./BadgeMedal";
import { useModalSlot } from "../../dms/components/modalContext";
import { useCloseProfileSheet } from "./profileSheetContext";
import { LADDERS, METALS, itemsOf, markText, type Item } from "./badges";
import "./badges.css";

const dateText = (at: string | null | undefined) =>
  at ? new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : null;
const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
// A medal's place in its row, for the pop-in stagger (capped, so long lists don't wait).
const stagger = (i: number) => ({ "--i": Math.min(i, 16) }) as CSSProperties;

// Counts up from 0 to `to` when first shown.
function useCountUp(to: number, ms = 900) {
  const [value, setValue] = useState(() => (reducedMotion() ? to : 0));
  useEffect(() => {
    if (reducedMotion()) {
      setValue(to);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      setValue(Math.round(to * (1 - Math.pow(1 - t, 3))));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [to, ms]);
  return value;
}


// How close a locked milestone is: the next one up a ladder only.
const closeness = (item: Item) =>
  !item.unlocked && item.target && item.current && item.ladder && item.step === item.ladder.findIndex((i) => !i.unlocked)
    ? item.current / item.target
    : 0;

const latestOf = (items: Item[], n: number) =>
  items
    .filter((i) => i.unlocked && i.at)
    .sort((a, b) => b.at!.localeCompare(a.at!))
    .slice(0, n);

// ---------- The medal ----------

export function Medal({
  item,
  size = "md",
  chip,
  className,
  progress,
}: {
  item: Item;
  size?: MedalSize;
  chip?: ReactNode;
  className?: string;
  progress?: number;
}) {
  return (
    <BadgeMedal
      theme={item.category.key}
      pose={item.pose}
      metal={item.metal}
      locked={!item.unlocked}
      size={size}
      figure={item.figure}
      icon={item.icon}
      label={item.category.title}
      className={className}
      progress={progress}
    >
      {!item.unlocked && (
        <span className="cv-medal-lock">
          <i className="fa-solid fa-lock"></i>
        </span>
      )}
      {chip !== undefined && <span className="cv-medal-chip">{chip}</span>}
    </BadgeMedal>
  );
}

// A medal with its name under it, which opens the viewer. It pops in after
// the ones before it.
function MedalButton({
  item,
  onOpen,
  chip,
  index = 0,
  size = "sm",
  glint = false,
}: {
  item: Item;
  onOpen: (item: Item) => void;
  chip?: ReactNode;
  index?: number;
  size?: MedalSize;
  glint?: boolean;
}) {
  return (
    <button
      type="button"
      className={`cv-medal-btn ${item.unlocked ? "" : "is-locked"}`.trim()}
      style={stagger(index)}
      aria-label={`${item.name}${item.unlocked ? "" : " (locked)"}`}
      onClick={() => onOpen(item)}
    >
      <Medal item={item} size={size} chip={chip} className={glint && item.unlocked ? "is-idle-glint" : undefined} />
      <span className="cv-medal-name">{item.name}</span>
    </button>
  );
}

// ---------- The viewer ----------

// A fact in the viewer: a label, its figure big, and what it counts.
function Fact({ label, value, unit, accent = false }: { label: string; value: ReactNode; unit?: string; accent?: boolean }) {
  return (
    <div className={accent ? "is-accent" : undefined}>
      <dt>{label}</dt>
      <dd>
        {value}
        {unit && <small>{unit}</small>}
      </dd>
    </div>
  );
}

// The viewer's own header: the sheet's grab handle, the category on a tile
// in its colour with where this badge sits, and a round close button.
function ViewerHead({ item, onClose }: { item: Item; onClose: () => void }) {
  const sheet = useModalSlot();
  const ladderKey = item.ladder ? item.id.split(":")[0] : null;
  const where = ladderKey
    ? `${LADDERS[ladderKey]?.label ?? "Career"} · Milestone ${(item.step ?? 0) + 1} of ${item.ladder!.length}`
    : item.row && item.row.length > 1
      ? `Match badge · ${item.row.indexOf(item) + 1} of ${item.row.length}`
      : "Match badge · won in one match";
  return (
    <header className="cv-viewer-head">
      <span className="cv-viewer-grab" aria-hidden="true"></span>
      <CategoryCrest theme={item.category.key} size={34} className="cv-viewer-head-icon" />
      <span className="cv-viewer-head-text">
        <strong>{item.category.title}</strong>
        <small>{where}</small>
      </span>
      <button type="button" className="cv-viewer-close" aria-label="Close" onClick={() => (sheet ? sheet.close() : onClose())}>
        <i className="fa-solid fa-xmark" aria-hidden="true"></i>
      </button>
    </header>
  );
}

// A badge up close, on a soft stage in its category's colour. A milestone
// shows its whole ladder as a row of big medals, swiped like the profile's
// rows (the next one's edge filling towards it), with every step a chip to
// jump to; a match badge, the same row of its category's match badges. Then its name and what
// it takes, and three facts: how far they've got, or when it was won.
function BadgeViewer({ item, onChange, onClose }: { item: Item; onChange: (item: Item) => void; onClose: () => void }) {
  const ladder = item.ladder;
  const step = item.step ?? 0;
  // What it swipes along: a milestone's ladder, or a match badge's fellow
  // match badges in its category; and where it sits there.
  const row = ladder ?? item.row;
  const at = row ? Math.max(0, row.indexOf(item)) : 0;
  const what = ladder ? "milestone" : "badge";
  const [direction, setDirection] = useState<"next" | "prev" | null>(null);
  // The row of big medals, swiped like the profile's: it opens on the one
  // they tapped, and the one that settles in the middle is the one shown below it.
  const [opened] = useState(at);
  const rail = useRail(row?.length ?? 1, opened, VIEW_SLOT);
  const steps = useRef<HTMLDivElement>(null);
  const current = item.current ?? 0;
  const left = item.target ? Math.max(0, item.target - current) : 0;
  const close = closeness(item);
  useEffect(() => {
    const to = row?.[rail.active];
    if (!to || to === item) return;
    setDirection(rail.active > at ? "next" : "prev");
    onChange(to);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rail.active]);
  // The chips and arrows glide the row there.
  const jump = (to: Item | undefined) => {
    const i = to && row ? row.indexOf(to) : -1;
    if (i >= 0 && to !== item) rail.go(i);
  };
  const go = (by: -1 | 1) => jump(row?.[at + by]);
  // Keep the chip for this one in the middle of its strip.
  useEffect(() => {
    const strip = steps.current;
    const chip = strip?.children[at] as HTMLElement | undefined;
    if (!strip || !chip) return;
    strip.scrollTo({ left: chip.offsetLeft - strip.clientWidth / 2 + chip.offsetWidth / 2, behavior: reducedMotion() ? "auto" : "smooth" });
  }, [at]);

  return (
    <BottomSheet title={`${item.category.title}: ${item.name}`} onClose={onClose} hero={<></>} className="cv-viewer-sheet">
      <div className={`cv-viewer is-${item.category.key}`}>
        <ViewerHead item={item} onClose={onClose} />
        {row ? (
          <div className="cv-viewer-stage is-rail">
            <button
              type="button"
              className="cv-viewer-arrow is-prev"
              aria-label={`Previous ${what}`}
              disabled={at === 0}
              onClick={() => go(-1)}
            >
              <i className="fa-solid fa-chevron-left" aria-hidden="true"></i>
            </button>
            <div ref={rail.ref} className="cv-rail cv-viewer-rail" data-no-swipe onScroll={rail.onScroll} style={rail.padding}>
              <div className="cv-rail-track cv-viewer-track" style={{ width: row.length * VIEW_SLOT }}>
                {row.map((it, i) => {
                  const near = closeness(it);
                  return (
                    <button
                      key={it.id}
                      ref={rail.slot(i)}
                      type="button"
                      className={`cv-rail-slot ${i === rail.active ? "is-active" : ""} ${it.unlocked ? "" : "is-locked"}`.trim()}
                      style={{ width: VIEW_SLOT }}
                      aria-label={`${it.name}${it.unlocked ? "" : " (locked)"}`}
                      aria-current={i === rail.active ? "true" : undefined}
                      onClick={() => i !== rail.active && rail.go(i)}
                    >
                      <span className="cv-rail-medal">
                        {i === rail.active && it.unlocked && (
                          <span key={it.id} className="cv-sparkles" aria-hidden="true">
                            {Array.from({ length: 10 }, (_, k) => (
                              <i key={k} style={{ "--a": `${k * 36}deg` } as CSSProperties}></i>
                            ))}
                          </span>
                        )}
                        <Medal item={it} size="xl" progress={near > 0 ? near : undefined} />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
            <button
              type="button"
              className="cv-viewer-arrow is-next"
              aria-label={`Next ${what}`}
              disabled={at === row.length - 1}
              onClick={() => go(1)}
            >
              <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
            </button>
          </div>
        ) : (
          <div className={`cv-viewer-stage ${item.unlocked ? "is-unlocked" : ""}`.trim()}>
            <div key={item.id} className={`cv-viewer-medal ${item.unlocked ? "is-unlocked" : "is-locked"}`}>
              {item.unlocked && (
                <span className="cv-sparkles" aria-hidden="true">
                  {Array.from({ length: 10 }, (_, i) => (
                    <i key={i} style={{ "--a": `${i * 36}deg` } as CSSProperties}></i>
                  ))}
                </span>
              )}
              <Medal item={item} size="xl" />
            </div>
          </div>
        )}

        {ladder && (
          <div ref={steps} className="cv-viewer-steps" data-no-swipe role="tablist" aria-label="Milestones">
            {ladder.map((s, i) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={i === step}
                aria-label={`${s.name}${s.unlocked ? "" : " (locked)"}`}
                className={`cv-step ${s.unlocked ? "is-unlocked" : ""} ${i === step ? "is-current" : ""}`.trim()}
                onClick={() => jump(s)}
              >
                {s.unlocked && <i className="fa-solid fa-check" aria-hidden="true"></i>}
                {markText(s.target!)}
              </button>
            ))}
          </div>
        )}

        <div key={`${item.id}-text`} className={`cv-viewer-text ${direction ? `from-${direction}` : ""}`.trim()}>
          <span className={`cv-viewer-status ${item.unlocked ? "is-unlocked" : ""}`.trim()}>
            <i className={`fa-solid ${item.unlocked ? "fa-circle-check" : "fa-lock"}`} aria-hidden="true"></i>
            {item.unlocked ? "Unlocked" : "Locked"}
            {ladder && <> · {titleCase(item.metal)}</>}
          </span>
          <h3 className="cv-viewer-name">{item.name}</h3>
          <p className="cv-viewer-rule">{item.rule}</p>

          {ladder ? (
            <dl className="cv-viewer-facts">
              {item.unlocked ? (
                <>
                  <Fact label="Metal" value={titleCase(item.metal)} />
                  <Fact label="Milestone" value={`${step + 1}`} unit={`of ${ladder.length}`} />
                  <Fact
                    label="Unlocked"
                    value={
                      item.matchId !== null ? (
                        <Link to={`/matches/${item.matchId}`} onClick={onClose}>
                          {dateText(item.at) ?? "See the match"} <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
                        </Link>
                      ) : (
                        (dateText(item.at) ?? "—")
                      )
                    }
                  />
                </>
              ) : close > 0 ? (
                <>
                  <Fact label="Now" value={current} unit={item.unit} />
                  <Fact label="To go" value={left} unit={item.unit} />
                  <Fact label="Done" value={`${Math.round(close * 100)}%`} accent />
                </>
              ) : (
                <>
                  <Fact label="Now" value={current} unit={item.unit} />
                  <Fact label="Needed" value={item.target} unit={item.unit} />
                  <Fact label="To go" value={left} unit={item.unit} accent />
                </>
              )}
            </dl>
          ) : item.unlocked ? (
            <dl className="cv-viewer-facts">
              <Fact
                label="Earned"
                value={item.count === 1 ? "Once" : `${item.count}`}
                unit={item.count === 1 ? undefined : "times"}
                accent
              />
              {item.best && <Fact label="Best" value={item.best} />}
              {item.matchId !== null && (
                <Fact
                  label={item.count !== undefined && item.count > 1 ? "Latest" : "Earned on"}
                  value={
                    <Link to={`/matches/${item.matchId}`} onClick={onClose}>
                      {dateText(item.at) ?? "See the match"} <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
                    </Link>
                  }
                />
              )}
            </dl>
          ) : (
            <p className="cv-viewer-hint">
              <i className="fa-solid fa-bolt" aria-hidden="true"></i> Do it in a match to unlock it
            </p>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}

// ---------- The showcase ----------

// The top of the Badges tab: how many are unlocked as a ring that fills,
// the metals won, the latest unlocked and the ones nearly there.
function Showcase({ items, onOpen }: { items: Item[]; onOpen: (item: Item) => void }) {
  const unlocked = items.filter((i) => i.unlocked);
  const share = items.length ? unlocked.length / items.length : 0;
  const shown = useCountUp(unlocked.length);
  const [filled, setFilled] = useState(reducedMotion());
  useEffect(() => {
    const frame = requestAnimationFrame(() => setFilled(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  const latest = latestOf(items, 8);
  const nearly = items
    .map((item) => ({ item, close: closeness(item) }))
    .filter((x) => x.close > 0)
    .sort((a, b) => b.close - a.close)
    .slice(0, 3);
  return (
    <section className="cv-showcase">
      <div className="cv-showcase-top">
        <div className="cv-showcase-ring" style={{ "--share": `${(filled ? share : 0) * 360}deg` } as CSSProperties}>
          <span>
            <strong>{shown}</strong>
            <small>of {items.length}</small>
          </span>
        </div>
        <div className="cv-showcase-text">
          <span className="cv-showcase-brand">
            Run<b>Mitra</b> badges
          </span>
          <h2>{unlocked.length === 0 ? "Your first badge awaits" : `${Math.round(share * 100)}% unlocked`}</h2>
          <ul className="cv-metal-tally">
            {METALS.map((metal) => {
              const n = unlocked.filter((i) => i.metal === metal).length;
              return n > 0 ? (
                <li key={metal} className={`is-${metal}`}>
                  <i aria-hidden="true"></i>
                  {n} {titleCase(metal)}
                </li>
              ) : null;
            })}
          </ul>
        </div>
      </div>

      {latest.length > 0 && (
        <div className="cv-showcase-row">
          <h3>Latest unlocked</h3>
          <div className="cv-showcase-strip">
            {latest.map((item, i) => (
              <MedalButton key={item.id} item={item} onOpen={onOpen} index={i} glint />
            ))}
          </div>
        </div>
      )}

      {nearly.length > 0 && (
        <div className="cv-showcase-row">
          <h3>Almost there</h3>
          <ul className="cv-nearly">
            {nearly.map(({ item, close }, i) => (
              <li key={item.id} style={stagger(i + 2)}>
                <button type="button" onClick={() => onOpen(item)}>
                  <Medal item={item} size="xs" />
                  <span className="cv-nearly-text">
                    <strong>{item.name}</strong>
                    <small>{item.rule}</small>
                    <span className={`cv-track is-${item.category.key}`} aria-hidden="true">
                      <span style={{ width: `${Math.round(close * 100)}%` }}></span>
                    </span>
                  </span>
                  <span className="cv-nearly-left">
                    {item.target! - item.current!}
                    <small>to go</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

// ---------- A ladder's rail ----------

// Slot widths in px: the medal in the middle at full size, the rest shrinking
// the further they sit from it (to SMALLEST at a slot away).
const SLOT = 96;
const VIEW_SLOT = 150;
const SMALLEST = 0.6;

// A row of medals to swipe through, as the profile's ladders and the viewer
// both have it: it scrolls and snaps natively, the medal in the middle full
// size and its neighbours smaller (each slot's --s), and says which is in the
// middle. It opens on `start` (on first showing, when its size changes and
// each time it comes back into sight), unless they've moved it since.
function useRail(count: number, start: number, width: number) {
  const [active, setActive] = useState(start);
  const ref = useRef<HTMLDivElement>(null);
  const slots = useRef<(HTMLElement | null)[]>([]);
  const moved = useRef(false);
  // Scrolls we make ourselves, so they don't count as theirs.
  const ours = useRef(0);
  const frame = useRef(0);

  const measure = () => {
    const el = ref.current;
    if (!el || !el.clientWidth) return;
    const box = el.getBoundingClientRect();
    const middle = box.left + box.width / 2;
    let nearest = 0;
    let best = Infinity;
    slots.current.slice(0, count).forEach((slot, i) => {
      if (!slot) return;
      const r = slot.getBoundingClientRect();
      const d = Math.abs(r.left + r.width / 2 - middle);
      slot.style.setProperty("--s", (1 - (1 - SMALLEST) * Math.min(1, d / width)).toFixed(3));
      if (d < best) {
        best = d;
        nearest = i;
      }
    });
    setActive(nearest);
  };
  // The side padding puts slot 0 in the middle at no scroll, so slot i is in
  // the middle at i slots' worth.
  const centre = (i: number, smooth: boolean) => {
    const el = ref.current;
    if (!el) return;
    const glide = smooth && !reducedMotion();
    ours.current = performance.now() + (glide ? 800 : 250);
    el.scrollTo({ left: i * width, behavior: glide ? "smooth" : "auto" });
  };

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const settle = () => {
      if (!moved.current) centre(start, false);
      measure();
    };
    settle();
    const resize = new ResizeObserver(settle);
    resize.observe(el);
    const sight = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) settle();
      else moved.current = false;
    });
    sight.observe(el);
    return () => {
      resize.disconnect();
      sight.disconnect();
      cancelAnimationFrame(frame.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start]);

  return {
    ref,
    active,
    // Each slot's element, to size and find the middle one.
    slot: (i: number) => (el: HTMLElement | null) => {
      slots.current[i] = el;
    },
    // A scroll that isn't ours is theirs: a swipe along the row.
    onScroll: () => {
      if (performance.now() > ours.current) moved.current = true;
      cancelAnimationFrame(frame.current);
      frame.current = requestAnimationFrame(measure);
    },
    go: (i: number) => {
      moved.current = true;
      centre(Math.max(0, Math.min(count - 1, i)), true);
    },
    padding: { paddingInline: `calc(50% - ${width / 2}px)` } as CSSProperties,
  };
}

// A career ladder as a row to swipe through: its milestones strung along a
// line that fills as far as they've got, the one in the middle grown big
// with its name and how it stands under the row. It opens on the next
// milestone to unlock (or the top one, once all are). Tap the middle medal
// to see it up close, or a side one to bring it to the middle.
function LadderRail({ items, count, onOpen }: { items: Item[]; count: number; onOpen: (item: Item) => void }) {
  const tier = items.filter((i) => i.unlocked).length;
  const start = Math.min(tier, items.length - 1);
  const rail = useRail(items.length, start, SLOT);
  const { active, go } = rail;

  const item = items[active];
  // The line runs from the first medal to the last, filled up to the last one
  // unlocked and part of the way on to the next.
  const before = tier > 0 ? items[tier - 1].target! : 0;
  const next = items[tier];
  const part = next && tier > 0 ? Math.max(0, Math.min(1, (count - before) / (next.target! - before))) : 0;
  const filled = items.length > 1 ? Math.min(1, (Math.max(0, tier - 1) + part) / (items.length - 1)) : tier ? 1 : 0;
  // How far towards the next milestone: drawn round its medal's edge.
  const nextShare = next ? Math.max(0, Math.min(1, count / next.target!)) : 0;

  return (
    <div className="cv-rail-wrap">
      <div className="cv-rail-viewport">
        <button
          type="button"
          className="cv-rail-arrow is-prev"
          aria-label="Previous milestone"
          disabled={active === 0}
          onClick={() => go(active - 1)}
        >
          <i className="fa-solid fa-chevron-left" aria-hidden="true"></i>
        </button>
        <div ref={rail.ref} className="cv-rail" data-no-swipe onScroll={rail.onScroll} style={rail.padding}>
          <div className="cv-rail-track" style={{ width: items.length * SLOT }}>
            <span className="cv-rail-line" aria-hidden="true">
              <span style={{ width: `${filled * 100}%` }}></span>
            </span>
            {items.map((it, i) => (
              <button
                key={it.id}
                ref={rail.slot(i)}
                type="button"
                className={`cv-rail-slot ${i === active ? "is-active" : ""} ${it.unlocked ? "" : "is-locked"}`.trim()}
                style={{ width: SLOT, ...stagger(Math.abs(i - start)) }}
                aria-label={`${it.name}${it.unlocked ? "" : " (locked)"}`}
                aria-current={i === active ? "true" : undefined}
                onFocus={() => i !== active && go(i)}
                onClick={() => (i === active ? onOpen(it) : go(i))}
              >
                <span className="cv-rail-medal">
                  <Medal
                    item={it}
                    size="lg"
                    progress={it === next ? nextShare : undefined}
                    chip={i === tier - 1 ? <i className="fa-solid fa-check" aria-label="Latest"></i> : undefined}
                  />
                </span>
              </button>
            ))}
          </div>
        </div>
        <button
          type="button"
          className="cv-rail-arrow is-next"
          aria-label="Next milestone"
          disabled={active === items.length - 1}
          onClick={() => go(active + 1)}
        >
          <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
        </button>
      </div>

      {/* Keyed by the milestone, so it fades in afresh as each comes to the middle. */}
      <button type="button" key={item.id} className="cv-rail-caption" onClick={() => onOpen(item)}>
        <span className="cv-rail-name">{item.name}</span>
        {item.unlocked ? (
          <span className={`cv-rail-status is-unlocked is-${item.metal}`}>
            <i aria-hidden="true"></i>
            {titleCase(item.metal)} · {item.rule}
            {item.at && <> · {dateText(item.at)}</>}
          </span>
        ) : item === next ? (
          <span className="cv-rail-progress">
            <span>
              <strong>{count}</strong> / {item.target} {item.unit}
            </span>
            <b>{item.target! - count} to go</b>
          </span>
        ) : (
          <span className="cv-rail-status">
            <i className="fa-solid fa-lock" aria-hidden="true"></i> {item.rule}
          </span>
        )}
      </button>
    </div>
  );
}

// ---------- A category's match badges ----------

// The badges won in one match, apart from the career milestones above them:
// one compact row, the ones they've earned first (with how many times), then
// the rest dimmed at the end, each a tap from the viewer.
function FeatRow({ feats, onOpen }: { feats: Item[]; onOpen: (item: Item) => void }) {
  const earned = feats.filter((f) => f.unlocked);
  return (
    <div className="cv-feats">
      <h3 className="cv-section-label">
        <i className="fa-solid fa-bolt" aria-hidden="true"></i>
        Match badges
        <small>won in one match</small>
        <span className="cv-count-chip">
          {earned.length}/{feats.length}
        </span>
      </h3>
      <div className="cv-feat-row" data-no-swipe>
        {feats.map((item, i) => (
          <button
            key={item.id}
            type="button"
            className={`cv-feat ${item.unlocked ? "" : "is-locked"}`.trim()}
            style={stagger(i)}
            aria-label={`${item.name}${item.unlocked ? `, earned ${item.count} times` : " (locked)"}`}
            onClick={() => onOpen(item)}
          >
            <Medal item={item} size="xs" />
            <span className="cv-feat-text">
              <strong>{item.name}</strong>
              <small>{item.unlocked ? (item.count === 1 ? "Once" : `×${item.count}`) : "Locked"}</small>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------- A category ----------

function CategoryCard({ group, onOpen }: { group: ReturnType<typeof itemsOf>[number]; onOpen: (item: Item) => void }) {
  const { category, ladders, feats, all, unlocked } = group;
  const share = all.length ? unlocked / all.length : 0;
  const pct = Math.round(share * 100);
  return (
    <section className={`cv-badges cv-badge-category is-${category.key}`}>
      <header className="cv-cat-head">
        <CategoryCrest theme={category.key} size={38} className="cv-cat-icon" />
        <span className="cv-cat-title">
          <h2>{category.title}</h2>
          <small>
            <strong>{unlocked}</strong> of {all.length} badges unlocked
          </small>
        </span>
        <span
          className="cv-cat-ring"
          style={{ "--share": `${share * 360}deg` } as CSSProperties}
          role="img"
          aria-label={`${pct}% unlocked`}
        >
          <span>{pct}%</span>
        </span>
      </header>

      {ladders.map(({ key, items, badge }) => (
        <div key={key} className="cv-ladder">
          <h3 className="cv-section-label">
            <i className="fa-solid fa-stairs" aria-hidden="true"></i>
            {LADDERS[key].label}
            <span className="cv-count-chip">
              {items.filter((i) => i.unlocked).length}/{items.length}
            </span>
          </h3>
          <LadderRail items={items} count={badge.count} onOpen={onOpen} />
        </div>
      ))}

      {feats.length > 0 && <FeatRow feats={feats} onOpen={onOpen} />}
    </section>
  );
}

// ---------- The Badges tab ----------

function useBadgeItems(playerId: number) {
  const query = useCricketPlayerBadges(playerId);
  const groups = query.data ? itemsOf(new Map(query.data.map((b) => [b.key, b]))) : null;
  return { ...query, groups };
}

// Every badge there is, for the full profile's Badges tab: the showcase,
// then a category at a time (or all of them), each medal opening the viewer.
export function BadgeShelf({ playerId }: { playerId: number }) {
  const { groups, isLoading, error, refetch } = useBadgeItems(playerId);
  const [show, setShow] = useState<string>("all");
  const [open, setOpen] = useState<Item | null>(null);
  if (isLoading) return <Loader />;
  if (!groups) {
    return (
      <section className="cv-badges">
        <LoadProblem what="badges" error={error} onRetry={() => void refetch()} />
      </section>
    );
  }
  const items = groups.flatMap((g) => g.all);
  const shown = show === "all" ? groups : groups.filter((g) => g.category.key === show);
  const chips = [
    { key: "all", title: "All", icon: "fa-border-all", unlocked: items.filter((i) => i.unlocked).length, total: items.length },
    ...groups.map((g) => ({
      key: g.category.key,
      title: g.category.title,
      icon: g.category.icon,
      unlocked: g.unlocked,
      total: g.all.length,
    })),
  ];

  return (
    <div className="cv-badge-cards">
      <Showcase items={items} onOpen={setOpen} />

      <div className="cv-badge-chips" role="tablist" aria-label="Badge categories">
        {chips.map((chip) => (
          <button
            key={chip.key}
            type="button"
            role="tab"
            aria-selected={show === chip.key}
            className={`cv-badge-chip is-${chip.key} ${show === chip.key ? "active" : ""}`.trim()}
            onClick={(e) => {
              setShow(chip.key);
              // Bring a chip half off the edge fully into view.
              e.currentTarget.scrollIntoView({ inline: "nearest", block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
            }}
          >
            <i className={`fa-solid ${chip.icon}`} aria-hidden="true"></i>
            {chip.title}
            <small>
              {chip.unlocked}/{chip.total}
            </small>
          </button>
        ))}
      </div>

      {/* Keyed by the choice, so the cards slide in afresh on each. */}
      <div key={show} className="cv-badge-category-list">
        {shown.map((group) => (
          <CategoryCard key={group.category.key} group={group} onOpen={setOpen} />
        ))}
      </div>

      {open && <BadgeViewer item={open} onChange={setOpen} onClose={() => setOpen(null)} />}
    </div>
  );
}

// A short line of badges for the profile (the sheet and My Profile): how many
// are unlocked, the latest few, and a way to all of them on the full profile.
export function BadgeSummary({ playerId }: { playerId: number }) {
  const { groups } = useBadgeItems(playerId);
  const closeSheet = useCloseProfileSheet();
  if (!groups) return null;
  const items = groups.flatMap((g) => g.all);
  const unlocked = items.filter((i) => i.unlocked);
  const latest = latestOf(items, 5);
  return (
    <Link to={`/players/${playerId}?tab=badges`} className="cv-badge-summary" onClick={() => closeSheet?.()}>
      <span className="cv-badges-head">
        <span aria-hidden="true">
          <i className="fa-solid fa-award"></i>
        </span>
        Badges
        <small>
          <strong>{unlocked.length}</strong> of {items.length} unlocked
        </small>
      </span>
      <span className="cv-badge-summary-row">
        {latest.length > 0 ? (
          <span className="cv-badge-summary-medals">
            {latest.map((item, i) => (
              <span key={item.id} className="cv-medal-pop" style={stagger(i)}>
                <Medal item={item} size="xs" />
              </span>
            ))}
          </span>
        ) : (
          <span className="cv-badge-summary-empty">No badges yet — see what's there to unlock</span>
        )}
        <span className="cv-badge-summary-more">
          See all <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
        </span>
      </span>
    </Link>
  );
}
