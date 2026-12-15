import { useEffect, useRef, useState } from "react";
import { BottomSheet } from "../admin/cricket/BottomSheet";
import { useReleaseNotes } from "../api/hooks/cricket/useReleaseNotes";
import type { ReleaseNote } from "../api/types";
import { isBusy } from "../app-shell/updateTiming";
import { ReleaseNoteContent } from "./ReleaseNoteContent";
import {
  formatReleaseDate,
  markReleaseNotesSeen,
  RELEASE_NOTE_KINDS,
  SHOW_WHATS_NEW_EVENT,
  unseenReleaseNotes,
} from "./releaseNotes";
import "./whatsNew.css";

// "What's new": opens by itself with the published notes this device hasn't
// shown yet (as soon as they're published, see releaseNotes.ts), and from
// the menu with all of them.

// The coloured top: the logo, the version and date, and how many changes of
// each kind there are.
function Hero({ note }: { note?: ReleaseNote }) {
  const counts = RELEASE_NOTE_KINDS.map(({ kind, label, icon }) => ({
    kind,
    label,
    icon,
    count: note?.items.filter((item) => item.kind === kind).length ?? 0,
  })).filter(({ count }) => count > 0);
  return (
    <div className="wn-hero">
      <span className="wn-handle" aria-hidden="true" />
      <span className="wn-ring wn-ring-1" aria-hidden="true" />
      <span className="wn-ring wn-ring-2" aria-hidden="true" />
      <span className="wn-ring wn-ring-3" aria-hidden="true" />
      <div className="wn-hero-top">
        <img src="/logo-mark.svg" alt="" className="wn-logo" />
        <div>
          <h2 className="wn-title">What's new</h2>
          <p className="wn-subtitle">
            {note ? (
              <>
                {note.version && <>Version {note.version} · </>}
                <time dateTime={note.date}>{formatReleaseDate(note.date)}</time>
                {!note.isPublished && <> · Draft</>}
              </>
            ) : (
              "RunMitra keeps getting better"
            )}
          </p>
        </div>
      </div>
      {counts.length > 0 && (
        <ul className="wn-counts">
          {counts.map(({ kind, label, icon, count }) => (
            <li key={kind}>
              <i className={`fa-solid ${icon}`} aria-hidden="true"></i> <b>{count}</b> {label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

type Shown = { notes: ReleaseNote[]; preview: boolean };

export function WhatsNew() {
  const { data: published } = useReleaseNotes();
  const [shown, setShown] = useState<Shown | null>(null);
  // For the listeners and timers below, which outlive a render.
  const publishedRef = useRef(published);
  const openRef = useRef(false);
  useEffect(() => {
    publishedRef.current = published;
    openRef.current = shown !== null;
  });

  // People only ever see the latest release (the list comes newest first);
  // the older ones stay on the Release notes page.
  // A new one (on loading, or a refetch on coming back to the app): show it
  // once nobody is mid-task (scoring, or a form open).
  useEffect(() => {
    if (!published || openRef.current) return;
    const unseen = unseenReleaseNotes(published);
    if (!unseen.length) return;
    let wait = 0;
    const show = () => {
      if (openRef.current) return;
      if (isBusy()) wait = window.setTimeout(show, 2_000);
      else setShown({ notes: unseen.slice(0, 1), preview: false });
    };
    wait = window.setTimeout(show, 800);
    return () => window.clearTimeout(wait);
  }, [published]);

  // From the menu (the latest), or a preview from the Release notes page.
  useEffect(() => {
    const open = (event: Event) => {
      const preview = (event as CustomEvent<ReleaseNote[] | undefined>).detail;
      setShown(preview ? { notes: preview, preview: true } : { notes: (publishedRef.current ?? []).slice(0, 1), preview: false });
    };
    window.addEventListener(SHOW_WHATS_NEW_EVENT, open);
    return () => window.removeEventListener(SHOW_WHATS_NEW_EVENT, open);
  }, []);

  if (!shown) return null;

  const close = () => {
    // Seeing the latest counts for the older ones too.
    if (!shown.preview) markReleaseNotesSeen(published ?? shown.notes);
    setShown(null);
  };

  // Only ever one: the latest, or the one being previewed.
  const note = shown.notes.at(0);

  return (
    <BottomSheet
      title="What's new"
      className="whats-new-sheet"
      onClose={close}
      hero={<Hero note={note} />}
      footer={
        <button type="button" className="wn-done" onClick={close}>
          Got it <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
        </button>
      }
    >
      {note ? (
        <ReleaseNoteContent note={note} />
      ) : (
        <p className="wn-empty">No updates yet. New features and fixes will show up here.</p>
      )}
    </BottomSheet>
  );
}
