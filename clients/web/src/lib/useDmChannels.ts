import { useQuery } from "@tanstack/react-query";
import type { components } from "@frend/api-client";

import { useAuthStore } from "../store/authStore";
import { apiClient } from "./apiClient";

export type DmChannel = components["schemas"]["DmChannelResponse"];

export function dmChannelsQueryKey() {
  return ["dms"] as const;
}

export function useDmChannels() {
  const accessToken = useAuthStore((state) => state.accessToken);

  return useQuery({
    queryKey: dmChannelsQueryKey(),
    queryFn: async () => {
      const { data, error } = await apiClient.GET("/dms", {});
      if (error) {
        throw new Error("Failed to load DM channels");
      }
      return data;
    },
    enabled: accessToken !== null,
  });
}
