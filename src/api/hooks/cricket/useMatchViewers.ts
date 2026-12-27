import { useEffect } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { API_BASE } from "../../../app-shell/platform";
import { apiClient, getAdminToken } from "../../client";
import type { ApiEnvelope, CricketFans, CricketMatchViewers, CricketReaction } from "../../types";

const VIEWER_ID_KEY = "cricdesk_viewer_id";
// A page open on a live match checks in this often, and says when it's put
// away or closed (useLeaveWhenGone). The API counts someone as watching for
// a little over two of these (see cricket-viewers.ts). The count on screen
// doesn't wait for this: the live channel brings each change within a few
// seconds (followLive). Every check-in is a request and a few database reads
// for every viewer, so not more often.
const CHECK_IN_MS = 30_000;

const newViewerId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

let sessionViewerId: string | null = null;

// A signed-out visitor's random id for this device, kept so they count once.
function viewerId() {
  try {
    const kept = localStorage.getItem(VIEWER_ID_KEY);
    if (kept) return kept;
    const made = sessionViewerId ?? newViewerId();
    localStorage.setItem(VIEWER_ID_KEY, made);
    return made;
  } catch {
    sessionViewerId ??= newViewerId();
    return sessionViewerId;
  }
}

// Counts this viewer on the match they have open, and brings back its viewer
// counts. A query rather than a mutation: it repeats on its own, stops while
// the page is hidden, and doesn't hold up the live score (useCricketMatch
// waits while any mutation is running).
export function useMatchViewers(id: number, { live, isPublic = false }: { live: boolean; isPublic?: boolean }) {
  return useQuery({
    queryKey: ["cricket-match-viewers", id],
    enabled: Number.isFinite(id) && id > 0,
    // Back on the page, check in at once, however fresh the counts held:
    // putting it away said they'd left (useLeaveWhenGone).
    refetchOnWindowFocus: "always",
    refetchInterval: live ? CHECK_IN_MS : false,
    retry: false,
    queryFn: async () => {
      const { data } = isPublic
        ? await apiClient.post<ApiEnvelope<CricketMatchViewers>>(`/admin/cricket/public/matches/${id}/view`, { viewerId: viewerId() })
        : await apiClient.post<ApiEnvelope<CricketMatchViewers>>(`/admin/cricket/matches/${id}/view`);
      return data.data;
    },
  });
}

// The count of who's watching the page holds, for the live channel to keep
// up to date (followLive): undefined until the first check-in brings it.
export const heldWatching = (queryClient: QueryClient, id: number) =>
  queryClient.getQueryData<CricketMatchViewers>(["cricket-match-viewers", id])?.watching;

// A new count from the live channel, straight onto the page.
export function setWatching(queryClient: QueryClient, id: number, watching: number) {
  queryClient.setQueryData<CricketMatchViewers>(["cricket-match-viewers", id], (held) => held && { ...held, watching });
}

// Tells the API this page has left the match. A keep-alive request, so it
// still gets through when the page itself is closing (a tab shut, the app
// swiped away), where an ordinary one is cut off with the page. One that
// doesn't get through is covered by the 70-second timeout.
function sendLeave(id: number, isPublic: boolean) {
  const token = isPublic ? null : getAdminToken();
  const path = isPublic ? `/admin/cricket/public/matches/${id}/view/leave` : `/admin/cricket/matches/${id}/view/leave`;
  try {
    void fetch(`${API_BASE}${path}`, {
      method: "POST",
      keepalive: true,
      headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
      body: JSON.stringify(isPublic ? { viewerId: viewerId() } : {}),
    }).catch(() => {});
  } catch {
    // No fetch, or it refused: the timeout covers it.
  }
}

// For the page that checks in (the match page, not each part showing the
// counts): when it's put away (another app, the screen off), closed or left,
// it says so, and the viewer stops counting at once rather than when their
// check-ins lapse. Coming back checks in again straight away (the counts
// query refetches on focus, and on the page opening again).
export function useLeaveWhenGone(id: number, { live, isPublic = false }: { live: boolean; isPublic?: boolean }) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!live || !Number.isFinite(id) || id <= 0) return;
    // Hiding and closing both fire as a tab shuts: say it once, until the
    // page is back on screen.
    let gone = false;
    const leave = () => {
      if (gone) return;
      gone = true;
      sendLeave(id, isPublic);
    };
    const onVisibility = () => {
      if (document.hidden) leave();
      else gone = false;
    };
    const onPageShow = () => {
      gone = false;
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", onPageShow);
      leave();
      // Opened again, the page checks in afresh rather than showing the
      // counts it held.
      void queryClient.invalidateQueries({ queryKey: ["cricket-match-viewers", id] });
    };
  }, [id, live, isPublic, queryClient]);
}

// A fan picking who wins (null takes it back) or sending a reaction; the
// answer's tallies go straight into the viewer counts the page holds. A
// plain call, not a mutation: the live score holds back while any mutation
// runs (useCricketMatch), and a burst of reactions mustn't stall it.
export function useFanAction(id: number, isPublic = false) {
  const queryClient = useQueryClient();
  return async (action: { vote?: 0 | 1 | null; react?: CricketReaction }) => {
    const { data } = isPublic
      ? await apiClient.post<ApiEnvelope<CricketFans>>(`/admin/cricket/public/matches/${id}/fans`, { viewerId: viewerId(), ...action })
      : await apiClient.post<ApiEnvelope<CricketFans>>(`/admin/cricket/matches/${id}/fans`, action);
    queryClient.setQueryData<CricketMatchViewers>(["cricket-match-viewers", id], (held) => held && { ...held, fans: data.data });
    return data.data;
  };
}
