import { useMutation, useQueryClient } from "@tanstack/react-query";

import { apiClient } from "./apiClient";
import { friendsQueryKey } from "./useFriends";

export function useUnfriend() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await apiClient.DELETE("/friends/{user_id}", {
        params: { path: { user_id: userId } },
      });
      if (error) {
        throw new Error("Failed to remove friend");
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: friendsQueryKey() });
    },
  });
}
