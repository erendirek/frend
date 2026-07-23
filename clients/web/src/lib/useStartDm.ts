import { useMutation, useQueryClient } from "@tanstack/react-query";

import { apiClient } from "./apiClient";
import { dmChannelsQueryKey } from "./useDmChannels";

export function useStartDm() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (userId: string) => {
      const { data, error } = await apiClient.POST("/dms", {
        body: { user_id: userId },
      });
      if (error || !data) {
        throw new Error("Failed to start DM");
      }
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: dmChannelsQueryKey() });
    },
  });
}
