import { useQuery } from "@tanstack/react-query";

import { useAuthStore } from "../store/authStore";
import { apiClient } from "./apiClient";

export function useGuilds() {
  const accessToken = useAuthStore((state) => state.accessToken);

  return useQuery({
    queryKey: ["guilds"],
    queryFn: async () => {
      const { data, error } = await apiClient.GET("/guilds", {});
      if (error) {
        throw new Error("Failed to load guilds");
      }
      return data;
    },
    enabled: accessToken !== null,
  });
}
