import { useQuery } from "@tanstack/react-query";

import { apiClient } from "./apiClient";

export function useUserLookup(username: string) {
  const trimmed = username.trim();

  return useQuery({
    queryKey: ["users", "lookup", trimmed],
    queryFn: async () => {
      const { data, error } = await apiClient.GET("/users/lookup", {
        params: { query: { username: trimmed } },
      });
      if (error) {
        return null;
      }
      return data;
    },
    enabled: trimmed.length > 0,
    retry: false,
  });
}
