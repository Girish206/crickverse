import type { CricketMatch } from "../api/types";

// The match a tournament's stream shows (the tournament overlay, at
// /overlay/tournament/:id), as the API works it out for the overlay
// (cricket-tournament-stream.ts): here for the Go live sheet's preview and
// its "Now on the stream". Keep the two alike.

// A result stays on the stream this long before the next match takes over
// (sooner if the next one starts: a live match always comes first).
export const RESULT_HOLD_MS = 10 * 60_000;
// A fixture still not started this long after its time is passed over.
export const STALE_FIXTURE_MS = 12 * 60 * 60_000;

type OnAirCandidate = Pick<CricketMatch, "id" | "status" | "scheduledAt" | "createdAt" | "completedAt">;

const time = (at: string) => new Date(at).getTime();
const finished = (match: OnAirCandidate) => match.status === "completed" || match.status === "abandoned";
const finishedAt = (match: OnAirCandidate) => time(match.completedAt ?? match.createdAt);

// The order of the fixtures: by time (untimed ones last), then as made.
function fixtureOrder(a: OnAirCandidate, b: OnAirCandidate) {
  const at = a.scheduledAt ? time(a.scheduledAt) : Infinity;
  const bt = b.scheduledAt ? time(b.scheduledAt) : Infinity;
  if (at !== bt) return at < bt ? -1 : 1;
  return time(a.createdAt) - time(b.createdAt) || a.id - b.id;
}

// The one an organiser put on the stream; else the live one (the first in
// fixture order, if two are on at once); else the last result, for
// RESULT_HOLD_MS after it finished; else the next fixture; else the last
// result for good (the tournament's over), or any fixture left.
export function onAirMatch<T extends OnAirCandidate>(matches: T[], pinnedId: number | null, now: number): T | null {
  const pinned = pinnedId === null ? undefined : matches.find((match) => match.id === pinnedId);
  if (pinned) return pinned;
  const fixtures = [...matches].sort(fixtureOrder);
  const live = fixtures.find((match) => match.status === "live");
  if (live) return live;
  const last = matches.filter(finished).sort((a, b) => finishedAt(b) - finishedAt(a))[0];
  if (last && now - finishedAt(last) < RESULT_HOLD_MS) return last;
  const scheduled = fixtures.filter((match) => match.status === "scheduled");
  const next = scheduled.find((match) => !match.scheduledAt || time(match.scheduledAt) >= now - STALE_FIXTURE_MS);
  return next ?? last ?? scheduled[0] ?? null;
}
