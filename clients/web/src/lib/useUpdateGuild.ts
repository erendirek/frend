import { useMutation, useQueryClient } from "@tanstack/react-query";

import { apiClient } from "./apiClient";

export function useUpdateGuild(guildId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (name: string) => {
      const { data, error } = await apiClient.PATCH("/guilds/{guild_id}", {
        params: { path: { guild_id: guildId } },
        body: { name },
      });
      if (error) {
        throw new Error("Failed to rename guild");
      }
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["guilds"] });
    },
  });
}
