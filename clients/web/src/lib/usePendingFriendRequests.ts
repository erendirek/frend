import { useQuery } from "@tanstack/react-query";

import { useAuthStore } from "../store/authStore";
import { apiClient } from "./apiClient";

export function pendingFriendRequestsQueryKey() {
  return ["friends", "requests"] as const;
}

export function usePendingFriendRequests() {
  const accessToken = useAuthStore((state) => state.accessToken);

  return useQuery({
    queryKey: pendingFriendRequestsQueryKey(),
    queryFn: async () => {
      const { data, error } = await apiClient.GET("/friends/requests", {});
      if (error) {
        throw new Error("Failed to load friend requests");
      }
      return data;
    },
    enabled: accessToken !== null,
  });
}
