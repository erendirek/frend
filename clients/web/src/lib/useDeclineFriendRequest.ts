import { useMutation, useQueryClient } from "@tanstack/react-query";

import { apiClient } from "./apiClient";
import { pendingFriendRequestsQueryKey } from "./usePendingFriendRequests";

export function useDeclineFriendRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await apiClient.POST(
        "/friends/requests/{user_id}/decline",
        {
          params: { path: { user_id: userId } },
        },
      );
      if (error) {
        throw new Error("Failed to decline friend request");
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: pendingFriendRequestsQueryKey(),
      });
    },
  });
}
