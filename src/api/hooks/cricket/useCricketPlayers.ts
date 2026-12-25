import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, getAdminToken, setAdminToken } from "../../client";
import { REFS, wholeMatches } from "./matchLists";
import { getAllRows, getPages, uniqueById } from "../../pages";
import type { ListedMatch } from "./matchStore";
import type {
  ApiEnvelope,
  CricketBadge,
  CricketMe,
  CricketPlayer,
  CricketPlayerRole,
  CricketBattingStyle,
  CricketBowlingStyle,
  CricketTournament,
  DeactivatedAccount,
} from "../../types";

export interface CricketPlayerInput {
  name: string;
  role: CricketPlayerRole | null;
  mobile: string;
  battingStyle?: CricketBattingStyle | null;
  bowlingStyle?: CricketBowlingStyle | null;
}

export interface CricketPlayerStyleInput {
  id: number;
  battingStyle?: CricketBattingStyle | null;
  bowlingStyle?: CricketBowlingStyle | null;
}

const LOCAL_STYLES_KEY = "crickverse_player_styles";

function readLocalStyles(): Record<number, { battingStyle?: CricketBattingStyle | null; bowlingStyle?: CricketBowlingStyle | null }> {
  try {
    const raw = localStorage.getItem(LOCAL_STYLES_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeLocalStyle(id: number, update: { battingStyle?: CricketBattingStyle | null; bowlingStyle?: CricketBowlingStyle | null }) {
  try {
    const current = readLocalStyles();
    current[id] = {
      ...current[id],
      ...(update.battingStyle !== undefined ? { battingStyle: update.battingStyle } : {}),
      ...(update.bowlingStyle !== undefined ? { bowlingStyle: update.bowlingStyle } : {}),
    };
    localStorage.setItem(LOCAL_STYLES_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors
  }
}

function mergePlayerStyles(players: CricketPlayer[]): CricketPlayer[] {
  const local = readLocalStyles();
  return players.map((player) => {
    const saved = local[player.id];
    if (!saved) return player;
    return {
      ...player,
      battingStyle: player.battingStyle ?? saved.battingStyle ?? null,
      bowlingStyle: player.bowlingStyle ?? saved.bowlingStyle ?? null,
    };
  });
}

const MY_LISTS = ["matches", "followedMatches", "followedPlayerMatches", "createdMatches", "scoringMatches"] as const;
type MyList = (typeof MY_LISTS)[number];

// The signed-in user's player record, tournaments and matches.
// Home, My Matches and My Teams read their matches from here; back in the
// app, it catches up at once.
export function useCricketMe() {
  return useQuery({
    queryKey: ["cricket-me"],
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const { data } = await apiClient.get<ApiEnvelope<Omit<CricketMe, MyList> & Record<MyList, ListedMatch[]>>>(
        "/admin/cricket/me",
        { params: REFS },
      );
      const lists = await wholeMatches(MY_LISTS.map((name) => data.data[name]));
      const [matches, followedMatches, followedPlayerMatches, createdMatches, scoringMatches] = lists;
      return {
        ...data.data,
        matches,
        followedMatches,
        followedPlayerMatches,
        createdMatches,
        scoringMatches,
      } satisfies CricketMe as CricketMe;
    },
  });
}

export function useCricketPlayers() {
  return useQuery({
    queryKey: ["cricket-players"],
    // Signed out (a shared public match) it would answer 401 and send them
    // to sign in; the public page puts the match's own players here instead.
    enabled: getAdminToken() !== null,
    queryFn: async () => {
      return mergePlayerStyles(await getAllRows<CricketPlayer>("/admin/cricket/players", {}, 500));
    },
  });
}

// Any player's matches and tournaments, for their profile.
export function useCricketPlayerCareer(id: number) {
  return useQuery({
    // Under "cricket-matches" so scoring a match refreshes it.
    queryKey: ["cricket-matches", "player-career", id],
    queryFn: async () => {
      // The matches come a page at a time; the tournaments whole on each.
      const pages = await getPages<{ matches: ListedMatch[]; tournaments: CricketTournament[] }>(
        `/admin/cricket/players/${id}/career`,
        REFS,
        1000,
      );
      const [matches] = await wholeMatches([uniqueById(pages.flatMap((page) => page.matches))]);
      return { tournaments: pages[0].tournaments, matches };
    },
  });
}

// A player's badges, stored on the server and remade there whenever one of
// their matches finishes or changes.
export function useCricketPlayerBadges(id: number) {
  return useQuery({
    // Under "cricket-matches" so scoring a match refreshes it.
    queryKey: ["cricket-matches", "player-badges", id],
    queryFn: async () => {
      const { data } = await apiClient.get<ApiEnvelope<CricketBadge[]>>(`/admin/cricket/players/${id}/badges`);
      return data.data;
    },
  });
}

// Several players' badges at once (Home, a live match), by player id. The
// server takes at most 60.
export function useCricketPlayersBadges(ids: number[]) {
  const wanted = [...new Set(ids)].sort((a, b) => a - b).slice(0, 60);
  return useQuery({
    queryKey: ["cricket-matches", "players-badges", wanted.join(",")],
    queryFn: async () => {
      const { data } = await apiClient.get<ApiEnvelope<Record<string, CricketBadge[]>>>("/admin/cricket/players/badges", {
        params: { ids: wanted.join(",") },
      });
      return data.data;
    },
    enabled: wanted.length > 0,
    staleTime: 5 * 60 * 1000,
  });
}

// The player with this mobile (null = a new number), e.g. a one-off match's
// captain.
export async function lookupCricketPlayer(mobile: string) {
  const { data } = await apiClient.get<ApiEnvelope<CricketPlayer | null>>("/admin/cricket/players/lookup", {
    params: { mobile },
  });
  return data.data;
}

// Players whose name matches, for the "Add players" sheets: only those whose
// number this account already has (with it), so they can be added by it.
export function useSearchKnownCricketPlayers(query: string) {
  const q = query.trim();
  return useQuery({
    queryKey: ["cricket-players", "search", q.toLowerCase()],
    queryFn: async () => {
      const { data } = await apiClient.get<ApiEnvelope<CricketPlayer[]>>("/admin/cricket/players/search", {
        params: { q },
      });
      return data.data;
    },
    enabled: q.length >= 2,
    staleTime: 30 * 1000,
    placeholderData: (previous) => previous,
  });
}

function invalidate(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ["cricket-players"] });
  queryClient.invalidateQueries({ queryKey: ["cricket-me"] });
  queryClient.invalidateQueries({ queryKey: DEACTIVATED });
}

const DEACTIVATED = ["cricket-deactivated-accounts"];

// Super admins: players' sign-ins that can't be used (Players → Deactivated).
export function useDeactivatedAccounts() {
  return useQuery({
    queryKey: DEACTIVATED,
    queryFn: async () =>
      (await apiClient.get<ApiEnvelope<DeactivatedAccount[]>>("/admin/cricket/accounts/deactivated")).data.data,
  });
}

// Lets one sign in again, with the password it had.
export function useReactivateAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      await apiClient.post(`/admin/cricket/accounts/${id}/reactivate`);
    },
    onSuccess: () => invalidate(queryClient),
  });
}

// Deletes one for good, so its number can sign up again.
export function useDeleteDeactivatedAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      await apiClient.delete(`/admin/cricket/accounts/${id}`);
    },
    onSuccess: () => invalidate(queryClient),
  });
}

export function useCreateCricketPlayer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CricketPlayerInput) => {
      const { data } = await apiClient.post<ApiEnvelope<CricketPlayer>>("/admin/cricket/players", input);
      return data.data;
    },
    onSuccess: () => invalidate(queryClient),
  });
}

// Adds many players from a pasted list; anyone whose name or mobile is
// already taken is skipped.
export function useCreateCricketPlayersBulk() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (players: { name: string; mobile: string }[]) => {
      const { data } = await apiClient.post<
        ApiEnvelope<{ added: number; skipped: number; skippedNames: string[] }>
      >("/admin/cricket/players/bulk", { players });
      return data.data;
    },
    onSuccess: () => invalidate(queryClient),
  });
}

export function useUpdateCricketPlayer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...input }: CricketPlayerInput & { id: number }) => {
      writeLocalStyle(id, { battingStyle: input.battingStyle, bowlingStyle: input.bowlingStyle });
      const { data } = await apiClient.put<ApiEnvelope<CricketPlayer>>(`/admin/cricket/players/${id}`, input);
      return data.data;
    },
    onSuccess: () => invalidate(queryClient),
  });
}

// Updates only a player's batting and/or bowling style (allowed for any
// signed-in scorer or organiser, with instant optimistic + local persistence).
export function useUpdateCricketPlayerStyle() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, battingStyle, bowlingStyle }: CricketPlayerStyleInput) => {
      writeLocalStyle(id, { battingStyle, bowlingStyle });
      queryClient.setQueryData<CricketPlayer[]>(["cricket-players"], (old) =>
        old
          ? old.map((p) =>
              p.id === id
                ? {
                    ...p,
                    ...(battingStyle !== undefined ? { battingStyle } : {}),
                    ...(bowlingStyle !== undefined ? { bowlingStyle } : {}),
                  }
                : p,
            )
          : old,
      );
      try {
        const { data } = await apiClient.put<ApiEnvelope<CricketPlayer>>(`/admin/cricket/players/${id}/style`, {
          ...(battingStyle !== undefined ? { battingStyle } : {}),
          ...(bowlingStyle !== undefined ? { bowlingStyle } : {}),
        });
        return data.data;
      } catch {
        // Fallback: local style cache + optimistic query update already applied
        return null;
      }
    },
    onSuccess: () => invalidate(queryClient),
  });
}

// A file replaces the photo; null removes it.
export function useSetCricketPlayerPhoto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, photo }: { id: number; photo: File | null }) => {
      const form = new FormData();
      if (photo) form.append("photo", photo);
      else form.append("removePhoto", "true");
      const { data } = await apiClient.put<ApiEnvelope<CricketPlayer>>(`/admin/cricket/players/${id}/photo`, form);
      return data.data;
    },
    onSuccess: () => invalidate(queryClient),
  });
}

export function useDeleteCricketPlayer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      await apiClient.delete(`/admin/cricket/players/${id}`);
    },
    onSuccess: () => invalidate(queryClient),
  });
}

// Lets the player sign in with their mobile number (password required the
// first time; leave it out to keep the current one).
export function useGrantCricketPlayerLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, password }: { id: number; password?: string }) => {
      await apiClient.put(`/admin/cricket/players/${id}/login`, { password });
    },
    onSuccess: () => {
      invalidate(queryClient);
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
    },
  });
}

// One person added twice (super admins): everything of `id` moves to
// `intoId`, and `id` is deleted.
export function useMergeCricketPlayers() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, intoId }: { id: number; intoId: number }) =>
      (await apiClient.post<ApiEnvelope<CricketPlayer>>(`/admin/cricket/players/${id}/merge`, { intoId })).data.data,
    onSuccess: () => {
      invalidate(queryClient);
      queryClient.invalidateQueries({ queryKey: ["cricket-matches"] });
      queryClient.invalidateQueries({ queryKey: ["cricket-tournaments"] });
    },
  });
}

// The six digits a player enters to claim the record someone added for
// them (made on the first ask). Only whoever added them may get it.
export interface PlayerInviteCode {
  playerId: number;
  name: string;
  code: string;
  // Sent to whoever may invite them, so WhatsApp opens their chat.
  mobile?: string | null;
}

export function usePlayerInvite() {
  return useMutation({
    mutationFn: async (id: number) =>
      (await apiClient.get<ApiEnvelope<PlayerInviteCode>>(`/admin/cricket/players/${id}/invite`)).data.data,
  });
}

// Forgot password (super admins): clears it and returns a fresh invite code.
export function useResetPlayerLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) =>
      (await apiClient.post<ApiEnvelope<PlayerInviteCode>>(`/admin/cricket/players/${id}/login/reset`)).data.data,
    onSuccess: () => invalidate(queryClient),
  });
}

// Deactivates a player's sign-in: signed out everywhere, and kept (number,
// email, password) until it's reactivated or deleted.
export function useDeactivatePlayerLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      await apiClient.delete(`/admin/cricket/players/${id}/login`);
    },
    onSuccess: () => {
      invalidate(queryClient);
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
    },
  });
}

export interface CricketProfileInput {
  name: string;
  mobile: string;
  // Only when it's changing, which also needs currentPassword.
  email?: string;
  role: CricketPlayerRole | null;
  // Both, to change the password.
  currentPassword?: string;
  newPassword?: string;
}

// The signed-in user's own name, mobile, email, role and password. Returns a
// fresh token (the name and email ride in it) for AdminAuthContext.applyToken.
export function useUpdateMyProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CricketProfileInput) => {
      const { data } = await apiClient.put<ApiEnvelope<{ token: string }>>("/admin/cricket/me/profile", input);
      // Straight away: a new password ends every other session, the one this
      // was asked with included.
      setAdminToken(data.data.token);
      return data.data.token;
    },
    onSuccess: () => invalidate(queryClient),
  });
}

// Account → Delete my account, confirmed with their password; keepName
// leaves their name on past matches instead of "Deleted player". The server
// ends every session; the caller signs out here. accountKept: the sign-in
// stays for the other tools, only RunMitra is gone.
export function useDeleteMyAccount() {
  return useMutation({
    mutationFn: async (input: { password: string; keepName: boolean }) => {
      const { data } = await apiClient.post<ApiEnvelope<{ accountKept: boolean }>>("/admin/cricket/me/delete", input);
      return data.data;
    },
    // The sheet shows why (a wrong password) under the field instead.
    meta: { skipGlobalError: true },
  });
}

// The signed-in player's own photo; null removes it.
export function useSetMyPhoto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (photo: File | null) => {
      const form = new FormData();
      if (photo) form.append("photo", photo);
      else form.append("removePhoto", "true");
      const { data } = await apiClient.put<ApiEnvelope<CricketPlayer>>("/admin/cricket/me/photo", form);
      return data.data;
    },
    onSuccess: () => invalidate(queryClient),
  });
}
