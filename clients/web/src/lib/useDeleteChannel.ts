import { useMutation, useQueryClient } from "@tanstack/react-query";

import { apiClient } from "./apiClient";

export function useDeleteChannel(guildId: string, channelId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const { error } = await apiClient.DELETE("/guilds/{guild_id}/channels/{channel_id}", {
        params: { path: { guild_id: guildId, channel_id: channelId } },
      });
      if (error) {
        throw new Error("Failed to delete channel");
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["guilds", guildId, "channels"] });
    },
  });
}
