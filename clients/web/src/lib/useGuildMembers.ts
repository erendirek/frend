import { useQuery } from "@tanstack/react-query";

import { apiClient } from "./apiClient";

export function useGuildMembers(guildId: string | null) {
  return useQuery({
    queryKey: ["guild-members", guildId],
    queryFn: async () => {
      const { data, error } = await apiClient.GET("/guilds/{guild_id}/members", {
        params: { path: { guild_id: guildId! } },
      });
      if (error) {
        throw new Error("Failed to load members");
      }
      return data;
    },
    enabled: guildId !== null,
  });
}
