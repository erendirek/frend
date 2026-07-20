import { useQuery } from "@tanstack/react-query";

import { useAuthStore } from "../store/authStore";
import { apiClient } from "./apiClient";

export function useMe() {
  const accessToken = useAuthStore((state) => state.accessToken);

  return useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const { data, error } = await apiClient.GET("/me", {});
      if (error) {
        throw new Error("Failed to load profile");
      }
      return data;
    },
    enabled: accessToken !== null,
  });
}
