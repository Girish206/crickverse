import { useState, type KeyboardEvent } from "react";
import { toast } from "sonner";
import { BottomSheet } from "../admin/cricket/BottomSheet";
import { useSaveReleaseNote } from "../api/hooks/cricket/useReleaseNotes";
import type { ReleaseNote, ReleaseNoteItem, ReleaseNoteKind } from "../api/types";
import { showWhatsNew } from "./releaseNotes";
import { parsePastedList } from "./pasteList";
import "./releaseNotesAdmin.css";

// Writing a release note (the Release notes page): when, which version,
// draft or published, then its changes.

const MAX_ITEMS = 20;
const TITLE_MAX = 60;
const TEXT_MAX = 300;

const KINDS: { kind: ReleaseNoteKind; label: string; icon: string }[] = [
  { kind: "new", label: "New", icon: "fa-star" },
  { kind: "improved", label: "Improved", icon: "fa-arrow-trend-up" },
  { kind: "fixed", label: "Fixed", icon: "fa-wrench" },
];

// A change being edited; the key keeps React's rows steady while reordering.
type Draft = ReleaseNoteItem & { key: number };
let nextKey = 1;
const draftOf = (item: ReleaseNoteItem): Draft => ({ ...item, key: nextKey++ });

function today() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function ReleaseNoteForm({ note, onClose }: { note?: ReleaseNote; onClose: () => void }) {
  const save = useSaveReleaseNote();
  const [date, setDate] = useState(note?.date ?? today());
  const [version, setVersion] = useState(note?.version ?? "");
  const [isPublished, setIsPublished] = useState(note?.isPublished ?? false);
  // The changes added so far, in order.
  const [items, setItems] = useState<Draft[]>(() => (note?.items ?? []).map(draftOf));
  // The one box that adds a change, or edits the one picked from the list.
  const [entry, setEntry] = useState<ReleaseNoteItem>({ kind: "new", title: "", text: "" });
  const [editingKey, setEditingKey] = useState<number | null>(null);
  const [mode, setMode] = useState<"single" | "paste">("single");
  const [pasted, setPasted] = useState("");
  const [showErrors, setShowErrors] = useState(false);
  const [entryError, setEntryError] = useState("");

  // A title typed in the box but not added yet still counts on save/preview.
  const pending = mode === "single" && entry.title.trim() ? entry : null;
  const finalItems: ReleaseNoteItem[] =
    pending && editingKey !== null
      ? items.map((item) => (item.key === editingKey ? { ...item, ...pending } : item))
      : pending
        ? [...items, pending]
        : items;
  const errors = {
    date: !date ? "Pick a date" : "",
    items: !finalItems.length ? "Add at least one change" : finalItems.length > MAX_ITEMS ? `At most ${MAX_ITEMS} changes` : "",
  };
  const hasErrors = !!errors.date || !!errors.items;

  const resetEntry = (kind: ReleaseNoteKind = entry.kind) => {
    setEntry({ kind, title: "", text: "" });
    setEditingKey(null);
    setEntryError("");
  };

  const commitEntry = () => {
    if (!entry.title.trim()) {
      setEntryError("Give it a title");
      return;
    }
    const clean = { kind: entry.kind, title: entry.title.trim(), text: entry.text.trim() };
    if (editingKey !== null) {
      setItems((list) => list.map((item) => (item.key === editingKey ? { ...item, ...clean } : item)));
    } else {
      if (items.length >= MAX_ITEMS) {
        setEntryError(`At most ${MAX_ITEMS} changes`);
        return;
      }
      setItems((list) => [...list, draftOf(clean)]);
    }
    resetEntry(entry.kind);
  };

  const startEdit = (item: Draft) => {
    setMode("single");
    setEditingKey(item.key);
    setEntry({ kind: item.kind, title: item.title, text: item.text });
    setEntryError("");
  };
  const remove = (key: number) => {
    setItems((list) => list.filter((item) => item.key !== key));
    if (key === editingKey) resetEntry();
  };
  const move = (index: number, by: number) =>
    setItems((list) => {
      const next = [...list];
      [next[index], next[index + by]] = [next[index + by], next[index]];
      return next;
    });

  const addPasted = () => {
    // Lines before any heading count as New.
    const parsed = parsePastedList(pasted);
    if (!parsed.length) {
      toast.error("Nothing to add — put one change on each line");
      return;
    }
    const room = MAX_ITEMS - items.length;
    setItems((list) => [...list, ...parsed.slice(0, room).map(draftOf)]);
    setPasted("");
    setMode("single");
    if (parsed.length > room) toast.error(`Only ${room} more fit — at most ${MAX_ITEMS} changes`);
    else toast.success(`Added ${parsed.length} ${parsed.length === 1 ? "change" : "changes"}`);
  };

  const onEnter = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commitEntry();
    }
  };

  const toNote = (): ReleaseNote => ({
    id: note?.id ?? 0,
    date,
    version: version.trim() || null,
    items: finalItems.map(({ kind, title, text }) => ({ kind, title: title.trim(), text: text.trim() })),
    isPublished,
    createdAt: note?.createdAt ?? "",
    updatedAt: note?.updatedAt ?? "",
  });

  const preview = () => {
    if (!finalItems.length) {
      toast.error("Add a change to preview");
      return;
    }
    showWhatsNew([toNote()]);
  };

  const submit = async () => {
    if (hasErrors) {
      setShowErrors(true);
      return;
    }
    const { date: d, version: v, items: list, isPublished: published } = toNote();
    try {
      await save.mutateAsync({ id: note?.id, date: d, version: v, items: list, isPublished: published });
      toast.success(published ? "Published — everyone sees it on their next visit" : "Draft saved");
      onClose();
    } catch {
      // The app's own handler says what went wrong (main.tsx); the form stays.
    }
  };

  const saveLabel = isPublished ? (note?.isPublished ? "Save" : "Publish") : "Save draft";

  return (
    <BottomSheet
      title={note ? "Edit release" : "New release"}
      icon="fa-solid fa-bullhorn"
      onClose={onClose}
      footer={
        <div className="rn-footer">
          <button type="button" className="rn-preview" onClick={preview}>
            <i className="fa-regular fa-eye" aria-hidden="true"></i> Preview
          </button>
          <button type="button" className="rn-save" onClick={submit} disabled={save.isPending}>
            {save.isPending ? "Saving…" : saveLabel}
          </button>
        </div>
      }
    >
      <div className="rn-form">
        <div className="rn-meta">
          <label className="rn-field">
            <span className="rn-label">Date <b>*</b></span>
            <input type="date" className="rn-input" value={date} onChange={(e) => setDate(e.target.value)} />
            {showErrors && errors.date && <small className="rn-error">{errors.date}</small>}
          </label>
          <label className="rn-field">
            <span className="rn-label">Version</span>
            <input
              className="rn-input"
              value={version}
              maxLength={20}
              placeholder="Optional · 1.3"
              title="Leave empty for live updates"
              onChange={(e) => setVersion(e.target.value)}
            />
          </label>
        </div>

        <label className="rn-publish">
          <i className={`fa-solid ${isPublished ? "fa-paper-plane" : "fa-file-pen"}`} aria-hidden="true"></i>
          <span>{isPublished ? "Published · everyone sees it" : "Draft · only admins see it"}</span>
          <input
            type="checkbox"
            role="switch"
            className="rn-switch"
            checked={isPublished}
            onChange={(e) => setIsPublished(e.target.checked)}
            aria-label="Published"
          />
        </label>

        <div className="rn-changes-head">
          <span>Changes</span>
          <small>{items.length}/{MAX_ITEMS}</small>
        </div>
        {showErrors && errors.items && <small className="rn-error">{errors.items}</small>}

        {/* What's added so far; tap one to edit it in the box below. */}
        {items.length > 0 && (
          <ul className="rn-items">
            {items.map((item, index) => {
              const kind = KINDS.find((k) => k.kind === item.kind)!;
              return (
                <li key={item.key} className={`rn-item${item.key === editingKey ? " is-editing" : ""}`}>
                  <button type="button" className="rn-item-main" onClick={() => startEdit(item)} title="Edit">
                    <span className={`rn-item-kind is-${item.kind}`} title={kind.label}>
                      <i className={`fa-solid ${kind.icon}`} aria-hidden="true"></i>
                    </span>
                    <span className="rn-item-text">
                      <strong>{item.title}</strong>
                      {item.text && <small>{item.text}</small>}
                    </span>
                  </button>
                  <span className="rn-change-tools">
                    <button type="button" onClick={() => move(index, -1)} disabled={index === 0} aria-label="Move up">
                      <i className="fa-solid fa-arrow-up" aria-hidden="true"></i>
                    </button>
                    <button type="button" onClick={() => move(index, 1)} disabled={index === items.length - 1} aria-label="Move down">
                      <i className="fa-solid fa-arrow-down" aria-hidden="true"></i>
                    </button>
                    <button type="button" onClick={() => remove(item.key)} aria-label="Remove change">
                      <i className="fa-solid fa-xmark" aria-hidden="true"></i>
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        {/* One box: add a change (or edit the one picked above), or paste many. */}
        <div className={`rn-change${editingKey !== null ? " is-editing" : ""}`}>
          <div className="rn-change-top">
            {mode === "paste" ? (
              <span className="rn-paste-title">
                <i className="fa-solid fa-paste" aria-hidden="true"></i> Paste a list
              </span>
            ) : (
              <div className="rn-kinds" role="radiogroup" aria-label="Kind of change">
                {KINDS.map(({ kind, label, icon }) => (
                  <button
                    key={kind}
                    type="button"
                    role="radio"
                    aria-checked={entry.kind === kind}
                    className={entry.kind === kind ? "active" : ""}
                    onClick={() => setEntry((v) => ({ ...v, kind }))}
                  >
                    <i className={`fa-solid ${icon}`} aria-hidden="true"></i> {label}
                  </button>
                ))}
              </div>
            )}
            {editingKey === null ? (
              <button type="button" className="rn-mode" onClick={() => setMode(mode === "paste" ? "single" : "paste")}>
                <i className={`fa-solid ${mode === "paste" ? "fa-pen" : "fa-paste"}`} aria-hidden="true"></i>
                {mode === "paste" ? "One by one" : "Paste a list"}
              </button>
            ) : (
              <span className="rn-mode is-label">Editing</span>
            )}
          </div>

          {mode === "single" ? (
            <>
              <input
                className="rn-input"
                value={entry.title}
                maxLength={TITLE_MAX}
                placeholder="Title · e.g. Pinned score"
                aria-label="Title"
                onChange={(e) => {
                  setEntry((v) => ({ ...v, title: e.target.value }));
                  setEntryError("");
                }}
                onKeyDown={onEnter}
              />
              <input
                className="rn-input"
                value={entry.text}
                maxLength={TEXT_MAX}
                placeholder="One short line · optional"
                aria-label="Description"
                onChange={(e) => setEntry((v) => ({ ...v, text: e.target.value }))}
                onKeyDown={onEnter}
              />
              {entryError && <small className="rn-error">{entryError}</small>}
              <div className="rn-entry-actions">
                {editingKey !== null && (
                  <button type="button" className="rn-preview" onClick={() => resetEntry()}>
                    Cancel
                  </button>
                )}
                <button
                  type="button"
                  className="rn-add"
                  onClick={commitEntry}
                  disabled={editingKey === null && items.length >= MAX_ITEMS}
                >
                  <i className={`fa-solid ${editingKey !== null ? "fa-check" : "fa-plus"}`} aria-hidden="true"></i>
                  {editingKey !== null ? "Update" : "Add"}
                </button>
              </div>
            </>
          ) : (
            <>
              <textarea
                className="rn-input"
                rows={5}
                autoFocus
                value={pasted}
                onChange={(e) => setPasted(e.target.value)}
                placeholder={"New\n- Pinned score: Keep a live match on every screen\nImprovements\n- Faster scoring - Balls save on weak signal\nBug fixes\n- No more flicker"}
              />
              <ul className="rn-paste-hints">
                <li>Headings <code>New</code>, <code>Improvements</code>, <code>Bug fixes</code> set the section</li>
                <li><code>Title: description</code> or <code>Title - description</code></li>
                <li>Or tag a line: <code>[fixed] Title</code> · no heading means New</li>
              </ul>
              <div className="rn-entry-actions">
                <button type="button" className="rn-preview" onClick={() => setMode("single")}>
                  Cancel
                </button>
                <button type="button" className="rn-add" onClick={addPasted} disabled={!pasted.trim()}>
                  <i className="fa-solid fa-plus" aria-hidden="true"></i> Add all
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}
