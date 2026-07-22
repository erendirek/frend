import { useMutation, useQueryClient } from "@tanstack/react-query";

import { apiClient } from "./apiClient";

export function useJoinGuild() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (guildId: string) => {
      const { data, error } = await apiClient.POST("/guilds/{guild_id}/join", {
        params: { path: { guild_id: guildId } },
      });
      if (error) {
        throw new Error("Failed to join guild");
      }
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["guilds"] });
    },
  });
}
