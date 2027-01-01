import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getNotifications, markAllNotificationsRead, markNotificationRead } from "@/modules/notifications/api/notifications.api";
import type { NotificationDTO } from "@/modules/notifications/types";

const KEY = ["alerts"];
interface Alerts {
  notifications: NotificationDTO[];
  unreadCount: number;
}

/** What happened on your trips: who joined, who commented, which one moved. */
export function useAlertsQuery() {
  return useQuery({ queryKey: KEY, queryFn: getNotifications, staleTime: 1000 * 60, refetchInterval: 1000 * 60 * 5 });
}

/** Marks one alert as read, or all of them. It shows at once; the server is told behind it. */
export function useReadAlerts() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id?: string) => (id ? markNotificationRead(id) : markAllNotificationsRead()),
    onMutate: (id) =>
      client.setQueryData<Alerts>(KEY, (now) => {
        if (!now) return now;
        const notifications = now.notifications.map((n) => (!id || n.id === id ? { ...n, read: true } : n));
        return { notifications, unreadCount: id ? Math.max(0, now.unreadCount - (now.notifications.some((n) => n.id === id && !n.read) ? 1 : 0)) : 0 };
      }),
    onError: () => client.invalidateQueries({ queryKey: KEY }),
  });
}
