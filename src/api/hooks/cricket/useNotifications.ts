import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { NOTIFICATION_EVENT } from "../../../app-shell/notificationEvent";
import { apiClient } from "../../client";
import type { ApiEnvelope, AppNotification } from "../../types";

const KEY = ["notifications"];
const LIST_KEY = [...KEY, "list"];
const UNREAD_KEY = [...KEY, "unread"];
const CHECK_MS = 60_000;

// Everything told to this account lately, newest first.
export function useNotifications() {
  return useQuery({
    queryKey: LIST_KEY,
    queryFn: async () =>
      (await apiClient.get<ApiEnvelope<AppNotification[]>>("/admin/cricket/notifications")).data.data,
    // Always the latest on opening the page.
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
}

// The number on the bell: checked each minute the app is on screen, on coming
// back to it, and as soon as the Android app is handed a notification.
export function useUnreadNotifications() {
  const queryClient = useQueryClient();
  useEffect(() => {
    const refresh = () => void queryClient.invalidateQueries({ queryKey: KEY });
    window.addEventListener(NOTIFICATION_EVENT, refresh);
    return () => window.removeEventListener(NOTIFICATION_EVENT, refresh);
  }, [queryClient]);
  const { data } = useQuery({
    queryKey: UNREAD_KEY,
    queryFn: async () =>
      (await apiClient.get<ApiEnvelope<{ unread: number }>>("/admin/cricket/notifications/unread")).data.data.unread,
    refetchInterval: CHECK_MS,
    refetchOnWindowFocus: true,
  });
  return data ?? 0;
}

// Marks everything up to this one read. The list on screen is left as it is,
// so what was new stays marked until the page is opened again.
export function useReadNotifications() {
  const queryClient = useQueryClient();
  return useMutation({
    // Only the bell's number is at stake: it's tried again on the next visit.
    meta: { skipGlobalError: true },
    mutationFn: async (upTo: number) => {
      await apiClient.post("/admin/cricket/notifications/read", { upTo });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: UNREAD_KEY }),
  });
}
