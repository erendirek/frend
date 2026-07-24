import { useMutation, useQueryClient } from "@tanstack/react-query";

import { apiClient } from "./apiClient";

export function useCreateChannel(guildId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      name,
      kind,
    }: {
      name: string;
      kind?: "guild" | "voice";
    }) => {
      const { data, error } = await apiClient.POST(
        "/guilds/{guild_id}/channels",
        {
          params: { path: { guild_id: guildId } },
          body: { name, kind },
        },
      );
      if (error) {
        throw new Error("Failed to create channel");
      }
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["guilds", guildId, "channels"],
      });
    },
  });
}
