import { useEffect, useLayoutEffect, useMemo } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { usePublicMatch, usePublicPlayerCards } from "../api/hooks/cricket/useCricketPublic";
import { OverlayScreen } from "./OverlayScreen";
import { readOverlayOptions } from "./overlayOptions";
import { useNameOf } from "./publicNames";
import "./overlay.css";

const NO_PLAYERS: never[] = [];

// /overlay/:id — the live-stream overlay: add it to OBS or Streamlabs as a
// Browser source (1920×1080) over the camera, or to a phone streaming app
// that takes a web overlay. A see-through page following the match ball by
// ball like a shared link (so the match, or its tournament, must be public).
// What it shows — the score bar, scorecard, playing XIs, summary, or each in
// turn as the match goes — and its details come from the link, which the
// match's Go live sheet makes (overlayOptions.ts).
export function OverlayPage() {
  const id = Number(useParams().id);
  const [params] = useSearchParams();
  const options = useMemo(() => readOverlayOptions(params), [params]);
  const { data, error } = usePublicMatch(id);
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
