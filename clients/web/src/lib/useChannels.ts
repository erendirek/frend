import { useQuery } from "@tanstack/react-query";

import { apiClient } from "./apiClient";

export function useChannels(guildId: string | null) {
  return useQuery({
    queryKey: ["guilds", guildId, "channels"],
    queryFn: async () => {
      const { data, error } = await apiClient.GET("/guilds/{guild_id}/channels", {
        params: { path: { guild_id: guildId! } },
      });
      if (error) {
        throw new Error("Failed to load channels");
      }
      return data;
    },
    enabled: guildId !== null,
  });
}
