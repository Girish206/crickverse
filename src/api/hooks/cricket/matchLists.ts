import { apiClient } from "../../client";
import type { ApiEnvelope, CricketMatch } from "../../types";
import { createMatchStore, type ListedMatch, type MatchBatch } from "./matchStore";

// The matches held on this device (see matchStore.ts). Signed-in and public
// pages keep their own: a public copy of a match leaves some details out.
const signedIn = createMatchStore();
const publicOnes = createMatchStore();

// Asks the API for a list as refs.
export const REFS = { refs: 1 };

const askFrom = (url: string) => async (ids: number[]) =>
  (await apiClient.post<ApiEnvelope<MatchBatch>>(url, { ids })).data.data;

export const wholeMatches = (lists: ListedMatch[][]) => signedIn.load(lists, askFrom("/admin/cricket/matches/batch"));

export const wholePublicMatches = async (tournamentId: number, list: ListedMatch[]) =>
  (await publicOnes.load([list], askFrom(`/admin/cricket/public/tournaments/${tournamentId}/matches/batch`)))[0];

export const holdMatch = (match: CricketMatch) => signedIn.put(match);

// Signing in or out: nothing of the last account's stays.
export function forgetMatches() {
  signedIn.clear();
  publicOnes.clear();
}
