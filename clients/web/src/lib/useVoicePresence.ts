import { useQuery, useQueryClient } from "@tanstack/react-query";

// Reactive reader for the gateway-populated cache key — see gateway.ts's
// VOICE_STATE_UPDATE handler, which is the only writer of
// ["channels", channelId, "voicePresence"]. There's no REST endpoint for
// this, so the queryFn just echoes back whatever's already in the cache (or
// []) and staleTime: Infinity keeps it from ever auto-refetching; useQuery
// still subscribes to the cache key, so this re-renders on every gateway
// write. Mirrors usePresence.ts exactly, for the voice-channel participant
// list instead of the text-channel presence dot.
export function useVoicePresence(channelId: string | null) {
  const queryClient = useQueryClient();
  const queryKey = ["channels", channelId, "voicePresence"];
  return useQuery<string[]>({
    queryKey,
    queryFn: () => queryClient.getQueryData<string[]>(queryKey) ?? [],
    staleTime: Infinity,
  });
}
