import { useInfiniteQuery } from "@tanstack/react-query";
import type { components } from "@frend/api-client";

import { apiClient } from "./apiClient";

export type Message = components["schemas"]["MessageResponse"];

export function messagesQueryKey(channelId: string) {
  return ["channels", channelId, "messages"] as const;
}

// The API returns pages newest-first, so the "next" page (older history) is
// cursored off the *last* message in the *last* page.
export function useMessages(channelId: string | null) {
  return useInfiniteQuery({
    queryKey: messagesQueryKey(channelId ?? ""),
    queryFn: async ({ pageParam }) => {
      const { data, error } = await apiClient.GET("/channels/{channel_id}/messages", {
        params: {
          path: { channel_id: channelId! },
          query: { limit: 50, before: pageParam },
        },
      });
      if (error || !data) {
        throw new Error("Failed to load messages");
      }
      return data;
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) =>
      lastPage.length > 0 ? lastPage[lastPage.length - 1].id : undefined,
    enabled: channelId !== null,
  });
}
