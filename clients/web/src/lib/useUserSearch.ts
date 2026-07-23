import { useQuery } from "@tanstack/react-query";
import type { components } from "@frend/api-client";

import { apiClient } from "./apiClient";

export type UserProfile = components["schemas"]["UserProfile"];

export function useUserSearch(query: string) {
  const trimmed = query.trim();

  return useQuery({
    queryKey: ["users", "search", trimmed],
    queryFn: async () => {
      const { data, error } = await apiClient.GET("/users/search", {
        params: { query: { q: trimmed } },
      });
      if (error) {
        throw new Error("Failed to search users");
      }
      return data;
    },
    enabled: trimmed.length > 0,
  });
}
