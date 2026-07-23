import { useMutation, useQueryClient } from "@tanstack/react-query";

import { apiClient } from "./apiClient";
import { friendsQueryKey } from "./useFriends";
import { pendingFriendRequestsQueryKey } from "./usePendingFriendRequests";

export function useSendFriendRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (userId: string) => {
      const { data, error } = await apiClient.POST("/friends/requests", {
        body: { user_id: userId },
      });
      if (error || !data) {
        throw new Error("Failed to send friend request");
      }
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: pendingFriendRequestsQueryKey(),
      });
      void queryClient.invalidateQueries({ queryKey: friendsQueryKey() });
    },
  });
}
