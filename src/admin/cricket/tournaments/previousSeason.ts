import { useMemo } from "react";
import { useCricketTournaments } from "../../../api/hooks/cricket/useCricketTournaments";
import type { CricketTournament } from "../../../api/types";
import { seasonLabelOf, seasonsOf, seriesOf } from "./TournamentCard";

// A new season of a recurring tournament: the season before it, and its
// players (squad and teams) who aren't in this one yet — not in its squad
// and not on any of its teams. Null for a one-off or a first season.
export function usePreviousSeasonPlayers(tournament: CricketTournament) {
  const { data: tournaments } = useCricketTournaments();
  return useMemo(() => {
    if (!tournaments) return null;
    // Newest first, so the one after this is the season before it.
    const seasons = seasonsOf(tournaments, seriesOf(tournament).key);
    const index = seasons.findIndex((season) => season.id === tournament.id);
    const previous = index === -1 ? undefined : seasons[index + 1];
    if (!previous) return null;
    const taken = new Set([...tournament.playerIds, ...tournament.teams.flatMap((team) => team.playerIds)]);
    const theirs = [...new Set([...previous.playerIds, ...previous.teams.flatMap((team) => team.playerIds)])];
    return {
      label: seasonLabelOf(previous, tournaments),
      playerIds: theirs.filter((id) => !taken.has(id)),
    };
  }, [tournaments, tournament]);
}
