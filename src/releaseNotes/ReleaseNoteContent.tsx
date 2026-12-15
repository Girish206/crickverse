import { useEffect, useRef, useState } from "react";
import { ImageViewer, viewerTrigger } from "../admin/cricket/ImageViewer";
import type { ReleaseNote, ReleaseNoteItem } from "../api/types";
import { formatReleaseDate, RELEASE_NOTE_KINDS } from "./releaseNotes";
import "./whatsNew.css";

// A release note as people read it: the changes with a picture as cards to
// swipe through, then the rest as a short list. Used by the What's new sheet
// and the Release notes page.

const kindOf = (item: ReleaseNoteItem) => RELEASE_NOTE_KINDS.find((k) => k.kind === item.kind) ?? RELEASE_NOTE_KINDS[0];

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// One change with its picture; tap the picture to see all of it full screen.
function Highlight({ item, onBroken }: { item: ReleaseNoteItem; onBroken: () => void }) {
  const [viewing, setViewing] = useState(false);
  const kind = kindOf(item);
  return (
    <li className="wn-card">
      <span className="wn-shot" aria-label={`${item.title}: view picture`} {...viewerTrigger(() => setViewing(true))}>
        <img src={item.imageUrl} alt="" onError={onBroken} />
        <span className="wn-shot-zoom" aria-hidden="true">
          <i className="fa-solid fa-expand"></i>
        </span>
      </span>
      <div className="wn-card-text">
        <span className={`wn-kind is-${item.kind}`}>
          <i className={`fa-solid ${kind.icon}`} aria-hidden="true"></i> {kind.label}
        </span>
        <strong>{item.title}</strong>
        {item.text && <p>{item.text}</p>}
      </div>
      {viewing && <ImageViewer src={item.imageUrl!} alt={item.title} title={item.title} onClose={() => setViewing(false)} />}
    </li>
  );
}

// The cards side by side: swiped on a phone, or moved with the arrows
// (mouse) and dots.
function Highlights({ items, onBroken }: { items: ReleaseNoteItem[]; onBroken: (url: string) => void }) {
  const rail = useRef<HTMLUListElement>(null);
  const [current, setCurrent] = useState(0);
  const shown = Math.min(current, items.length - 1);

  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    const onScroll = () => {
      // The last card stops short of the left edge, so the end counts as it.
      if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 4) return setCurrent(el.children.length - 1);
      const at = [...el.children].map((card) => Math.abs((card as HTMLElement).offsetLeft - el.scrollLeft));
      setCurrent(at.indexOf(Math.min(...at)));
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  const goTo = (index: number) => {
    const el = rail.current;
    const card = el?.children[index] as HTMLElement | undefined;
    if (el && card) el.scrollTo({ left: card.offsetLeft, behavior: reducedMotion() ? "auto" : "smooth" });
  };

  const several = items.length > 1;
  return (
    <section className="wn-highlights">
      <div className="wn-section-head">
        <h3>Highlights</h3>
        {several && (
          <span className="wn-arrows">
            <button type="button" onClick={() => goTo(shown - 1)} disabled={shown === 0} aria-label="Previous highlight">
              <i className="fa-solid fa-chevron-left" aria-hidden="true"></i>
            </button>
            <button type="button" onClick={() => goTo(shown + 1)} disabled={shown === items.length - 1} aria-label="Next highlight">
              <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
            </button>
          </span>
        )}
      </div>
      <ul ref={rail} className={`wn-rail${several ? "" : " is-single"}`}>
        {items.map((item) => (
          <Highlight key={item.imageUrl} item={item} onBroken={() => onBroken(item.imageUrl!)} />
        ))}
      </ul>
      {several && (
        <div className="wn-dots">
          {items.map((item, index) => (
            <button
              key={item.imageUrl}
              type="button"
              className={index === shown ? "is-current" : ""}
              aria-label={`Highlight ${index + 1} of ${items.length}: ${item.title}`}
              aria-current={index === shown}
              onClick={() => goTo(index)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

// `withMeta` (the Release notes page) puts the version, date and `badge` on
// top; the sheet has them in its header.
export function ReleaseNoteContent({ note, badge, withMeta = false }: { note: ReleaseNote; badge?: string; withMeta?: boolean }) {
  // Pictures that couldn't load: their changes join the list.
  const [broken, setBroken] = useState<string[]>([]);
  const ordered = RELEASE_NOTE_KINDS.flatMap(({ kind }) => note.items.filter((item) => item.kind === kind));
  const highlights = ordered.filter((item) => item.imageUrl && !broken.includes(item.imageUrl));
  const rest = ordered.filter((item) => !highlights.includes(item));

  return (
    <div className="wn-note">
      {withMeta && (
        <div className="wn-meta">
          <span>
            {note.version && <>Version {note.version} · </>}
            <time dateTime={note.date}>{formatReleaseDate(note.date)}</time>
          </span>
          {badge && <span className="wn-badge">{badge}</span>}
        </div>
      )}
      {highlights.length > 0 && (
        <Highlights items={highlights} onBroken={(url) => setBroken((list) => (list.includes(url) ? list : [...list, url]))} />
      )}
      {rest.length > 0 && (
        <section>
          {highlights.length > 0 && (
            <div className="wn-section-head">
              <h3>Also in this update</h3>
            </div>
          )}
          <ul className="wn-rows">
            {rest.map((item, index) => {
              const kind = kindOf(item);
              return (
                <li key={index}>
                  <span className={`wn-row-icon is-${item.kind}`} title={kind.label}>
                    <i className={`fa-solid ${kind.icon}`} aria-hidden="true"></i>
                    <span className="visually-hidden">{kind.label}</span>
                  </span>
                  <span className="wn-row-text">
                    <strong>{item.title}</strong>
                    {item.text && <span>{item.text}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
