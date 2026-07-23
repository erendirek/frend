import { useMutation, useQueryClient } from "@tanstack/react-query";

import { apiClient } from "./apiClient";
import { friendsQueryKey } from "./useFriends";
import { pendingFriendRequestsQueryKey } from "./usePendingFriendRequests";

export function useAcceptFriendRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (userId: string) => {
      const { data, error } = await apiClient.POST(
        "/friends/requests/{user_id}/accept",
        {
          params: { path: { user_id: userId } },
        },
      );
      if (error || !data) {
        throw new Error("Failed to accept friend request");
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
