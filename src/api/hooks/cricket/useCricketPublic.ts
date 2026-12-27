import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { apiClient } from "../../client";
import { getPages, uniqueById } from "../../pages";
import { followLive } from "./followLive";
import { heldWatching, setWatching } from "./useMatchViewers";
import { REFS, wholePublicMatches } from "./matchLists";
import type { ListedMatch } from "./matchStore";
import type { ApiEnvelope, CricketMatch, CricketPlayer, CricketTournament } from "../../types";

// Shared links, signed out: a match or tournament its organiser made public.
// These endpoints need no sign-in, and answer 404 for anything not public
// (the same as a missing one), so a 404 never sends anyone to sign in.

export type PublicPlayer = Pick<CricketPlayer, "id" | "name" | "role" | "photoUrl" | "battingStyle" | "bowlingStyle">;

// A player's totals for the live-stream overlay's player card (the API's
// cricket-player-cards.ts): counted as their profile counts them.
export interface PlayerCardLine {
  matches: number;
  innings: number;
  runs: number;
  balls: number;
  notOuts: number;
  highest: number;
  highestNotOut: boolean;
  fifties: number;
  hundreds: number;
  bowlingInnings: number;
  legalBalls: number;
  conceded: number;
  wickets: number;
  bestWickets: number;
  bestRuns: number;
}

// Their career before this match, and this tournament's part of it (null
// for a match outside a tournament).
export interface PlayerCardFigures {
  id: number;
  career: PlayerCardLine;
  tournament: PlayerCardLine | null;
}

export interface PublicTournamentCard {
  id: number;
  name: string;
  logoUrl: string | null;
  isPublic: boolean;
  // Its stream's settings, which the match streams with until it's given its
  // own (CricketTournament.overlay).
  overlay?: string | null;
}

export interface PublicMatchData {
  match: CricketMatch;
  tournament: PublicTournamentCard | null;
  players: PublicPlayer[];
}

export interface PublicTournamentData {
  tournament: CricketTournament;
  matches: CricketMatch[];
  players: PublicPlayer[];
}

// Not public (or not there): show the "private" screen.
export const isNotPublic = (error: unknown) => isAxiosError(error) && error.response?.status === 404;

type CricketInningsData = CricketMatch["innings"][number];
type LiveMatch = Omit<CricketMatch, "innings"> & { innings: (CricketInningsData & { fromBall: number })[] };

// The match in full once; while it's live, each change as it happens: only
// the new balls (and the latest details), added onto what's held — like
// useCricketMatch (see followLive). `always`: followed whatever its state,
// for the stream overlay, which is up before the toss and after the result,
// and follows its settings as they change (CricketMatch.overlay).
export function usePublicMatch(id: number, { always = false } = {}) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["cricket-public", "match", id],
    enabled: Number.isFinite(id) && id > 0,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const { data } = await apiClient.get<ApiEnvelope<PublicMatchData>>(`/admin/cricket/public/matches/${id}`);
      return data.data;
    },
  });
  const following = always ? Boolean(query.data) : query.data?.match.status === "live";

  useEffect(() => {
    if (!following) return;
    const key = ["cricket-public", "match", id];
    let held: PublicMatchData | undefined;
    return followLive<LiveMatch>({
      url: `/admin/cricket/public/matches/${id}/live`,
      ask: () => {
        held = queryClient.getQueryData<PublicMatchData>(key);
        return (
          held && {
            known: held.match.innings.map((inn) => inn.balls.length).join(","),
            since: held.match.updatedAt,
            watching: heldWatching(queryClient, id),
          }
        );
      },
      apply: (data, watching) => {
        if (watching !== undefined) setWatching(queryClient, id, watching);
        // A full reload landed meanwhile: keep that.
        if (!data || !held || queryClient.getQueryData(key) !== held) return;
        const asked = held;
        const match: CricketMatch = {
          ...data,
          innings: data.innings.map(({ fromBall, balls, ...inn }, i) => ({
            ...inn,
            balls: [...(asked.match.innings[i]?.balls ?? []).slice(0, fromBall), ...balls],
          })),
        };
        queryClient.setQueryData<PublicMatchData>(key, { ...asked, match });
      },
    });
  }, [id, following, queryClient]);

  return query;
}

// The figures for a public match's player cards, by player id: asked once
// (they're from other matches, so they don't move while this one is on).
export function usePublicPlayerCards(id: number, enabled = true) {
  return useQuery({
    queryKey: ["cricket-public", "player-cards", id],
    enabled: enabled && Number.isFinite(id) && id > 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: 2,
    queryFn: async () => {
      const { data } = await apiClient.get<ApiEnvelope<{ players: PlayerCardFigures[] }>>(
        `/admin/cricket/public/matches/${id}/player-cards`,
      );
      return new Map(data.data.players.map((player) => [player.id, player]));
    },
  });
}

// `refreshMs`: asked again this often (the stream overlay's points table,
// for matches on other grounds); only the matches changed since come whole.
export function usePublicTournament(id: number, { enabled = true, refreshMs }: { enabled?: boolean; refreshMs?: number } = {}) {
  return useQuery({
    queryKey: ["cricket-public", "tournament", id],
    enabled: enabled && Number.isFinite(id) && id > 0,
    refetchOnWindowFocus: true,
    refetchInterval: refreshMs ?? false,
    queryFn: async () => {
      // The matches come a page at a time, with the players of each page.
      const pages = await getPages<Omit<PublicTournamentData, "matches"> & { matches: ListedMatch[] }>(
        `/admin/cricket/public/tournaments/${id}`,
        REFS,
        1000,
      );
      const matches = uniqueById(pages.flatMap((page) => page.matches));
      return {
        ...pages[0],
        players: uniqueById(pages.flatMap((page) => page.players)),
        matches: await wholePublicMatches(id, matches),
      };
    },
  });
}

// A tournament stream's overlay (/overlay/tournament/:id): the match on now
// (onAir.ts) and the stream's settings, with the tournament's name and logo.
export interface TournamentOnAir {
  matchId: number | null;
  overlay: string | null;
  name: string;
  logoUrl: string | null;
}

// How often the tournament overlay asks which match is on: a change of
// match, or of the stream's settings, shows within this.
const ON_AIR_POLL_MS = 5_000;

// Asked every few seconds for as long as the overlay runs, also while OBS
// has it out of view, so it's on the right match when it comes back.
export function useTournamentOnAir(id: number) {
  return useQuery({
    queryKey: ["cricket-public", "on-air", id],
    enabled: Number.isFinite(id) && id > 0,
    refetchInterval: ON_AIR_POLL_MS,
    refetchIntervalInBackground: true,
    queryFn: async () => {
      const { data } = await apiClient.get<ApiEnvelope<TournamentOnAir>>(`/admin/cricket/public/tournaments/${id}/on-air`);
      return data.data;
    },
  });
}
