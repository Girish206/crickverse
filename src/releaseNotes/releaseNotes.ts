import type { ReleaseNote, ReleaseNoteKind } from "../api/types";

// Which "What's new" notes this device has shown. The notes themselves come
// from the API (written on the Release notes page by a super admin), so a
// new one reaches everyone without a deploy. Each device remembers the ids
// it has shown, not just the newest: a draft can be published after a note
// written later, and is still news then.

const SEEN_KEY = "runmitra.releaseNotes.seen";
// Set on a fresh install: whatever exists by the first load isn't news.
const FRESH = "fresh";

function read() {
  try {
    return localStorage.getItem(SEEN_KEY);
  } catch {
    return null;
  }
}

function write(value: string) {
  try {
    localStorage.setItem(SEEN_KEY, value);
  } catch {
    // Without storage they show again next time.
  }
}

const seenIds = (value: string | null) => new Set((value ?? "").split(",").map(Number).filter(Boolean));

// Run once at startup, before anyone can sign in. Nothing recorded and
// nobody signed in: a fresh install or a new browser, so the notes that
// already exist are skipped. Signed in with nothing recorded: someone using
// RunMitra from before release notes, who sees the latest one.
export function initReleaseNotes(signedIn: boolean) {
  if (read() === null && !signedIn) write(FRESH);
}

export function markReleaseNotesSeen(notes: ReleaseNote[]) {
  const seen = seenIds(read());
  notes.forEach((note) => seen.add(note.id));
  // Never "" for none: that still says this device has looked.
  write([...seen].join(",") || "0");
}

// The published notes not shown on this device yet, newest first.
export function unseenReleaseNotes(notes: ReleaseNote[]): ReleaseNote[] {
  const value = read();
  if (value === FRESH) {
    markReleaseNotesSeen(notes);
    return [];
  }
  if (value === null) return notes.slice(0, 1);
  const seen = seenIds(value);
  return notes.filter((note) => !seen.has(note.id));
}

// Ask the What's new sheet to open: with the latest published note (the
// menu's button), or with the notes given as a preview (the Release notes
// page), which doesn't count as seeing them.
export const SHOW_WHATS_NEW_EVENT = "runmitra:show-whats-new";
export const showWhatsNew = (preview?: ReleaseNote[]) =>
  window.dispatchEvent(new CustomEvent<ReleaseNote[] | undefined>(SHOW_WHATS_NEW_EVENT, { detail: preview }));

// The kinds of change, in the order they're shown.
export const RELEASE_NOTE_KINDS: { kind: ReleaseNoteKind; label: string; icon: string }[] = [
  { kind: "new", label: "New", icon: "fa-star" },
  { kind: "improved", label: "Improved", icon: "fa-arrow-trend-up" },
  { kind: "fixed", label: "Fixed", icon: "fa-wrench" },
];

export const formatReleaseDate = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
