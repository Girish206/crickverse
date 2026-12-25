import { useEffect, useLayoutEffect, useMemo } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { usePublicMatch, usePublicPlayerCards } from "../api/hooks/cricket/useCricketPublic";
import { OverlayScreen } from "./OverlayScreen";
import { overlayOptionsOf } from "./overlayOptions";
import { useNameOf } from "./publicNames";
import "./overlay.css";

const NO_PLAYERS: never[] = [];

// /overlay/:id — the live-stream overlay: add it to OBS or Streamlabs as a
// Browser source (1920×1080) over the camera, or to a phone streaming app
// that takes a web overlay. A see-through page following the match ball by
// ball like a shared link (so the match, or its tournament, must be public).
// What it shows — the score bar, scorecard, playing XIs, summary, or each in
// turn as the match goes — and its details are set in the match's Go live
// sheet and change on the stream as they're changed there; on a match never
// set up there, they come from the link the sheet made (overlayOptions.ts).
// Followed from before the toss to after the result.
export function OverlayPage() {
  const id = Number(useParams().id);
  const [params] = useSearchParams();
  const { data, error } = usePublicMatch(id, { always: true });
  const saved = data?.match.overlay;
  const options = useMemo(() => overlayOptionsOf(saved, params), [saved, params]);
  // Each player's career and tournament figures, for the player cards.
  const { data: figures } = usePublicPlayerCards(id, options.cards && Boolean(data));
  const queryClient = useQueryClient();
  const players = data?.players;
  const nameOf = useNameOf(players ?? NO_PLAYERS);

  // The burst looks names up in the shared player list, as on the public page.
  useLayoutEffect(() => {
    if (players) queryClient.setQueryData(["cricket-players"], players);
  }, [players, queryClient]);

  // See-through, whatever the app's theme paints behind pages.
  useEffect(() => {
    document.documentElement.classList.add("cv-overlay-root");
    return () => document.documentElement.classList.remove("cv-overlay-root");
  }, []);

  if (!data) {
    return error ? <div className="cv-overlay-note">Overlay unavailable: is the match public?</div> : null;
  }
  return (
    <OverlayScreen
      match={data.match}
      nameOf={nameOf}
      tournamentName={data.tournament?.name ?? null}
      tournamentLogo={data.tournament?.logoUrl ?? null}
      options={options}
      players={data.players}
      figures={figures}
    />
  );
}
