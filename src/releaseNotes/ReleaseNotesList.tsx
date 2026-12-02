import type { ReleaseNote } from "../api/types";
import { formatReleaseDate, RELEASE_NOTE_GROUPS } from "./releaseNotes";
import "./whatsNew.css";

// Release notes as people read them: the date, then New / Improvements /
// Bug fixes. Used by the What's new sheet and the Release notes page.

export function ReleaseNoteContent({ note, badge }: { note: ReleaseNote; badge?: string }) {
  return (
    <>
      <div className="wn-meta">
        <span>
          {note.version && <>Version {note.version} · </>}
          <time dateTime={note.date}>{formatReleaseDate(note.date)}</time>
        </span>
        {badge && <span className="wn-badge">{badge}</span>}
      </div>
      {RELEASE_NOTE_GROUPS.map(({ kind, label }) => {
        const items = note.items.filter((item) => item.kind === kind);
        if (!items.length) return null;
        return (
          <div key={kind} className="wn-group">
            <h3 className="wn-group-label">{label}</h3>
            <ul className="wn-items">
              {items.map((item, index) => (
                <li key={index}>
                  <strong>{item.title}</strong>
                  {item.text && <> – {item.text}</>}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </>
  );
}

export function ReleaseNotesList({ notes, latestId }: { notes: ReleaseNote[]; latestId?: number }) {
  return (
    <div className="wn-body">
      {notes.map((note) => (
        <section key={note.id} className="wn-release">
          <ReleaseNoteContent
            note={note}
            badge={!note.isPublished ? "Draft" : note.id === latestId ? "Latest" : undefined}
          />
        </section>
      ))}
    </div>
  );
}
