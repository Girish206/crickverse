import { useState } from "react";
import { toast } from "sonner";
import { Button } from "../admin/components/Button";
import { ListCard } from "../admin/components/ListCard";
import { Loader } from "../admin/components/Loader";
import { confirmDelete } from "../admin/components/confirmDelete";
import { useDeleteReleaseNote, useReleaseNotes } from "../api/hooks/cricket/useReleaseNotes";
import { messageFor } from "../api/mutationErrors";
import type { ReleaseNote } from "../api/types";
import { ReleaseNoteForm } from "./ReleaseNoteForm";
import { ReleaseNoteContent } from "./ReleaseNoteContent";
import { showWhatsNew } from "./releaseNotes";
import "../admin/dms/css/adminDisplays.css";
import "../admin/admin.css";
import "../admin/cricket/cricket.css";
import "./releaseNotesAdmin.css";
import { EmptyState } from "../admin/components/EmptyState";

// Super admins write RunMitra's "What's new" notes here. A published note
// pops up for everyone the next time they open RunMitra; drafts stay here.

type Editing = { note?: ReleaseNote } | null;

export function ReleaseNotesPage() {
  const { data: notes, isLoading, isError, error } = useReleaseNotes({ withDrafts: true });
  const remove = useDeleteReleaseNote();
  const [editing, setEditing] = useState<Editing>(null);

  const latestPublishedId = notes?.find((note) => note.isPublished)?.id;

  const handleDelete = async (note: ReleaseNote) => {
    if (!(await confirmDelete("release note", note.version ? `Version ${note.version}` : note.date))) return;
    // A failure shows its own message (main.tsx).
    remove.mutate(note.id, { onSuccess: () => toast.success("Release note deleted") });
  };

  return (
    <ListCard
      title="Release notes"
      icon="fa-solid fa-bullhorn"
      subtitle="What people see in “What’s new”"
      plain
      page
      action={
        <Button onClick={() => setEditing({})}>
          <i className="fa-solid fa-plus" aria-hidden="true"></i> New release
        </Button>
      }
    >
      <p className="rn-page-hint">
        Published notes pop up as “What’s new” for everyone the next time they open RunMitra. Drafts are only seen here.
      </p>

      {isLoading ? (
        <Loader label="Loading release notes" />
      ) : isError ? (
        <div className="admin-empty-state">{messageFor(error)}</div>
      ) : !notes?.length ? (
        <EmptyState icon="fa-bullhorn" title="No release notes yet">
          Tap “New release” to write the first one.
        </EmptyState>
      ) : (
        <div className="rn-list">
          {notes.map((note) => (
            <article key={note.id} className={`rn-card${note.isPublished ? "" : " is-draft"}`}>
              <ReleaseNoteContent
                note={note}
                withMeta
                badge={!note.isPublished ? "Draft" : note.id === latestPublishedId ? "Latest" : undefined}
              />
              <div className="rn-card-actions">
                <button type="button" onClick={() => showWhatsNew([note])}>
                  <i className="fa-regular fa-eye" aria-hidden="true"></i> Preview
                </button>
                <button type="button" onClick={() => setEditing({ note })}>
                  <i className="fa-solid fa-pen" aria-hidden="true"></i> Edit
                </button>
                <button type="button" className="is-danger" onClick={() => handleDelete(note)}>
                  <i className="fa-solid fa-trash" aria-hidden="true"></i> Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {editing && <ReleaseNoteForm note={editing.note} onClose={() => setEditing(null)} />}
    </ListCard>
  );
}
