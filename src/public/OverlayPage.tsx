import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  usePublicMatch,
  usePublicPlayerCards,
  usePublicTournament,
  useTournamentOnAir,
  type TournamentOnAir,
} from "../api/hooks/cricket/useCricketPublic";
import { OverlayScreen } from "./OverlayScreen";
import { overlayStandings, type OverlayStandings } from "./overlayStandings";
import { overlayOptionsOf, type OverlayView } from "./overlayOptions";
import { useNameOf } from "./publicNames";
import type { CricketMatch } from "../api/types";
import "./overlay.css";

const NO_PLAYERS: never[] = [];

// The points table is asked for again this often, for the tournament's other
// matches (other grounds); only those changed since come whole. This match's
// own result counts the moment it's in.
const TABLE_REFRESH_MS = 2 * 60_000;

// Its tournament's points table(s), while `wanted`: the public tournament,
// with `match` as followed here.
// The screens that need the tournament's matches.
const TOURNAMENT_VIEWS: OverlayView[] = ["auto", "table", "leaders", "bracket"];

function usePublicStandings(match: CricketMatch | undefined, wanted: boolean): OverlayStandings | null {
  const tournamentId = match?.tournamentId ?? 0;
  const { data } = usePublicTournament(tournamentId, {
    enabled: wanted && tournamentId > 0,
    refreshMs: TABLE_REFRESH_MS,
  });
  return useMemo(
    () => (data && match ? overlayStandings(data.tournament, data.matches, match, data.players) : null),
    [data, match],
  );
}

// See-through, whatever the app's theme paints behind pages.
function useSeeThrough() {
  useEffect(() => {
    document.documentElement.classList.add("cv-overlay-root");
    return () => document.documentElement.classList.remove("cv-overlay-root");
  }, []);
}

interface MatchOverlayProps {
  id: number;
  // Streaming the whole tournament: the stream's settings, name and logo,
  // asked every few seconds (fresher than the match's copy of them).
  stream?: TournamentOnAir;
  // Moving on to the tournament's next match (see OverlayScreen).
  leaving?: () => void;
  entering?: boolean;
}

// One match on the stream, followed ball by ball like a shared link (so the
// match, or its tournament, must be public) from before the toss to after
// the result. Its settings are its own from its Go live sheet, changing on
// the stream as they're changed there; on a match never set up there, its
// tournament's stream settings; on one in neither, the link's own
// (overlayOptions.ts).
function MatchOverlay({ id, stream, leaving, entering }: MatchOverlayProps) {
  const [params] = useSearchParams();
  const { data, error } = usePublicMatch(id, { always: true });
  const saved = data?.match.overlay;
  const inherited = stream ? stream.overlay : data?.tournament?.overlay;
  const options = useMemo(() => overlayOptionsOf(saved, params, inherited), [saved, params, inherited]);
  // Each player's career and tournament figures, for the player cards.
  const { data: figures } = usePublicPlayerCards(id, options.cards && Boolean(data));
  // Its tournament's points table, leaderboards and knockouts, for Auto
  // (after the result) or on their own.
  const standings = usePublicStandings(data?.match, TOURNAMENT_VIEWS.includes(options.view));
  const queryClient = useQueryClient();
  const players = data?.players;
  const nameOf = useNameOf(players ?? NO_PLAYERS);

  // The burst looks names up in the shared player list, as on the public page.
  useLayoutEffect(() => {
    if (players) queryClient.setQueryData(["cricket-players"], players);
  }, [players, queryClient]);

  if (!data) {
    return error ? <div className="cv-overlay-note">Overlay unavailable: is the match public?</div> : null;
  }
  return (
    <OverlayScreen
      match={data.match}
      nameOf={nameOf}
      tournamentName={stream?.name ?? data.tournament?.name ?? null}
      tournamentLogo={stream ? stream.logoUrl : (data.tournament?.logoUrl ?? null)}
      options={options}
      players={data.players}
      figures={figures}
      leaving={leaving}
      entering={entering}
      standings={standings}
    />
  );
}

// /overlay/:id — the live-stream overlay for one match: add it to OBS or
// Streamlabs as a Browser source (1920×1080) over the camera, or to a phone
// streaming app that takes a web overlay. What it shows — the score bar,
// scorecard, playing XIs, summary, or each in turn as the match goes — and
// its details are set in the match's Go live sheet.
export function OverlayPage() {
  useSeeThrough();
  return <MatchOverlay id={Number(useParams().id)} />;
}

// /overlay/tournament/:id — the overlay for a whole public tournament: one
// link for the stream, on whichever match is on (onAir.ts), moving to the
// next by itself with the logo transition between them. Set up in the
// tournament's Go live sheet; a match's own Go live settings apply to it.
export function TournamentOverlayPage() {
  useSeeThrough();
  const { data: stream, error } = useTournamentOnAir(Number(useParams().id));
  const due = stream?.matchId ?? null;
  const [shown, setShown] = useState<number | null>(null);
  // The first match goes straight up; each after it under the logo.
  const [moved, setMoved] = useState(false);
  if (shown === null && due !== null) setShown(due);
  // The next match is loaded before the one up hands over to it.
  const next = due !== null && shown !== null && due !== shown ? due : null;
  const { data: nextData } = usePublicMatch(next ?? 0);
  const latest = useRef(due);
  useEffect(() => {
    latest.current = due;
  }, [due]);
  const moveOn = useCallback(() => {
    setMoved(true);
    setShown(latest.current);
  }, []);

  if (!stream) {
    return error ? <div className="cv-overlay-note">Overlay unavailable: is the tournament public?</div> : null;
  }
  // No matches yet: nothing over the camera.
  if (shown === null) return null;
  return (
    <MatchOverlay
      key={shown}
      id={shown}
      stream={stream}
      leaving={next !== null && nextData ? moveOn : undefined}
      entering={moved}
    />
  );
}
