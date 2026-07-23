import { useQuery } from "@tanstack/react-query";
import type { components } from "@frend/api-client";

import { useAuthStore } from "../store/authStore";
import { apiClient } from "./apiClient";

export type Friendship = components["schemas"]["FriendshipResponse"];

export function friendsQueryKey() {
  return ["friends"] as const;
}

export function useFriends() {
  const accessToken = useAuthStore((state) => state.accessToken);

  return useQuery({
    queryKey: friendsQueryKey(),
    queryFn: async () => {
      const { data, error } = await apiClient.GET("/friends", {});
      if (error) {
        throw new Error("Failed to load friends");
      }
      return data;
    },
    enabled: accessToken !== null,
  });
}
