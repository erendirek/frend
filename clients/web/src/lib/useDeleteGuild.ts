import { useMutation, useQueryClient } from "@tanstack/react-query";

import { apiClient } from "./apiClient";

export function useDeleteGuild(guildId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const { error } = await apiClient.DELETE("/guilds/{guild_id}", {
        params: { path: { guild_id: guildId } },
      });
      if (error) {
        throw new Error("Failed to delete guild");
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["guilds"] });
    },
  });
}
