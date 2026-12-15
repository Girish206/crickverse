import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "../../client";
import type { ApiEnvelope, ReleaseNote, ReleaseNoteInput } from "../../types";

const KEY = ["release-notes"];

// Published notes, newest first; with drafts too for a super admin's page.
// Checked again on coming back to the app, so a note published meanwhile
// pops up without a reload.
export function useReleaseNotes({ withDrafts = false, enabled = true } = {}) {
  return useQuery({
    queryKey: [...KEY, withDrafts ? "all" : "published"],
    queryFn: async () => {
      const { data } = await apiClient.get<ApiEnvelope<ReleaseNote[]>>("/admin/cricket/release-notes", {
        params: withDrafts ? { all: 1 } : undefined,
      });
      return data.data;
    },
    enabled,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: true,
  });
}

// Stores a picture for a change; its path then goes on the saved note.
export function useUploadReleaseNoteImage() {
  return useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append("image", file);
      const { data } = await apiClient.post<ApiEnvelope<{ url: string }>>("/admin/cricket/release-notes/images", form);
      return data.data.url;
    },
  });
}

export function useSaveReleaseNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...input }: ReleaseNoteInput & { id?: number }) => {
      const { data } = id
        ? await apiClient.put<ApiEnvelope<ReleaseNote>>(`/admin/cricket/release-notes/${id}`, input)
        : await apiClient.post<ApiEnvelope<ReleaseNote>>("/admin/cricket/release-notes", input);
      return data.data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDeleteReleaseNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      await apiClient.delete(`/admin/cricket/release-notes/${id}`);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}
