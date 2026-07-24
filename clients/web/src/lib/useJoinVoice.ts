import { useMutation } from "@tanstack/react-query";

import { apiClient } from "./apiClient";

export function useJoinVoice(channelId: string) {
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await apiClient.POST(
        "/channels/{channel_id}/voice/join",
        { params: { path: { channel_id: channelId } } },
      );
      if (error || !data) {
        throw new Error("Failed to join voice channel");
      }
      return data;
    },
  });
}
