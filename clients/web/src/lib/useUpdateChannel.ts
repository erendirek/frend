import { useMutation, useQueryClient } from "@tanstack/react-query";

import { apiClient } from "./apiClient";

export function useUpdateChannel(guildId: string, channelId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (name: string) => {
      const { data, error } = await apiClient.PATCH("/guilds/{guild_id}/channels/{channel_id}", {
        params: { path: { guild_id: guildId, channel_id: channelId } },
        body: { name },
      });
      if (error) {
        throw new Error("Failed to rename channel");
      }
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["guilds", guildId, "channels"] });
    },
  });
}
