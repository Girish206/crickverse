import { isAxiosError } from "axios";
import { messageFor } from "../../api/mutationErrors";

// Why a match, tournament or team page has nothing to show: it isn't there,
// it isn't theirs to see (the API says why), or it couldn't be loaded.
// Offline, a request waits for the connection without failing: no error then.
export function LoadProblem({
  what,
  error,
  missing = false,
  onRetry,
}: {
  what: "match" | "tournament" | "team" | "badges";
  error: unknown;
  // Loaded, but without the one asked for (a team number that's gone).
  missing?: boolean;
  onRetry: () => void;
}) {
  const status = isAxiosError(error) ? error.response?.status : undefined;
  if (status === 403) return <p>{messageFor(error)}</p>;
  // 400: the address isn't a real id.
  if (missing || status === 404 || status === 400) {
    return <p>{what[0].toUpperCase() + what.slice(1)} not found.</p>;
  }
  return (
    <div role="alert">
      <p>Couldn't load the {what}. Check your connection and try again.</p>
      <button type="button" className="btn btn-sm btn-outline-secondary" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}
