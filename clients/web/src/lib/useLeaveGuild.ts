import { useMutation, useQueryClient } from "@tanstack/react-query";

import { apiClient } from "./apiClient";

export function useLeaveGuild(guildId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const { error } = await apiClient.DELETE("/guilds/{guild_id}/leave", {
        params: { path: { guild_id: guildId } },
      });
      if (error) {
        throw new Error("Failed to leave guild");
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["guilds"] });
    },
  });
}
