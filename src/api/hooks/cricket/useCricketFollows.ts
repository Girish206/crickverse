import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "../../client";
import { getPages, uniqueById } from "../../pages";
import type {
  ApiEnvelope,
  CricketFollow,
  CricketFollowCounts,
  CricketFollowLists,
  CricketFollowTarget,
  CricketMyFollows,
} from "../../types";

const targetParams = (target: CricketFollowTarget) => ({
  kind: target.kind,
  targetId: target.targetId,
  ...(target.teamIndex !== null ? { teamIndex: target.teamIndex } : {}),
});

export const sameTarget = (a: CricketFollowTarget, b: CricketFollowTarget) =>
  a.kind === b.kind && a.targetId === b.targetId && a.teamIndex === b.teamIndex;

// The signed-in player's follows.
export function useMyFollows() {
  return useQuery({
    queryKey: ["cricket-follows"],
    queryFn: async () => {
      const pages = await getPages<CricketMyFollows>("/admin/cricket/follows", {}, 500);
      return { playerId: pages[0].playerId, follows: uniqueById(pages.flatMap((page) => page.follows)) };
    },
  });
}

export function useFollowCounts(target: CricketFollowTarget, enabled = true) {
  return useQuery({
    enabled,
    queryKey: ["cricket-follow-counts", target.kind, target.targetId, target.teamIndex],
    queryFn: async () => {
      const { data } = await apiClient.get<ApiEnvelope<CricketFollowCounts>>("/admin/cricket/follows/counts", {
        params: targetParams(target),
      });
      return data.data;
    },
  });
}

// Who follows the target and what a player follows (loaded when asked for).
export function useFollowLists(target: CricketFollowTarget, enabled = true) {
  return useQuery({
    enabled,
    queryKey: ["cricket-follow-lists", target.kind, target.targetId, target.teamIndex],
    queryFn: async () => {
      // Paged, the API sends one list at a time.
      const list = (name: keyof CricketFollowLists) =>
        getPages<CricketFollow[] | CricketFollowLists>("/admin/cricket/follows/lists", { ...targetParams(target), list: name }, 500)
          // An API from before paging sends both lists, whole.
          .then((pages) => uniqueById(pages.flatMap((page) => (Array.isArray(page) ? page : page[name]))));
      const [followers, following] = await Promise.all([
        list("followers"),
        target.kind === "player" ? list("following") : Promise.resolve([]),
      ]);
      return { followers, following } satisfies CricketFollowLists;
    },
  });
}

// Follows (follow: true) or unfollows the target.
export function useSetFollow() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ target, follow }: { target: CricketFollowTarget; follow: boolean }) => {
      const { data } = follow
        ? await apiClient.post<ApiEnvelope<CricketMyFollows>>("/admin/cricket/follows", targetParams(target))
        : await apiClient.delete<ApiEnvelope<CricketMyFollows>>("/admin/cricket/follows", {
            params: targetParams(target),
          });
      return data.data;
    },
    onSuccess: (follows) => {
      queryClient.setQueryData(["cricket-follows"], follows);
      queryClient.invalidateQueries({ queryKey: ["cricket-follow-counts"] });
      queryClient.invalidateQueries({ queryKey: ["cricket-follow-lists"] });
      queryClient.invalidateQueries({ queryKey: ["cricket-me"] });
    },
  });
}
