import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";

import { useVoicePresence } from "./useVoicePresence";

function makeWrapper(queryClient: QueryClient) {
  return function wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };
}

describe("useVoicePresence", () => {
  it("starts empty when nothing has been written to the cache", async () => {
    const queryClient = new QueryClient();
    const { result } = renderHook(() => useVoicePresence("channel-1"), {
      wrapper: makeWrapper(queryClient),
    });

    await waitFor(() => expect(result.current.data).toEqual([]));
  });

  it("reflects voice presence written to the gateway's cache key", async () => {
    const queryClient = new QueryClient();
    const { result } = renderHook(() => useVoicePresence("channel-1"), {
      wrapper: makeWrapper(queryClient),
    });
    await waitFor(() => expect(result.current.data).toEqual([]));

    act(() => {
      queryClient.setQueryData(
        ["channels", "channel-1", "voicePresence"],
        ["user-1", "user-2"],
      );
    });

    await waitFor(() =>
      expect(result.current.data).toEqual(["user-1", "user-2"]),
    );
  });

  it("does not mix up voice presence between different channels", async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(
      ["channels", "channel-2", "voicePresence"],
      ["user-9"],
    );

    const { result } = renderHook(() => useVoicePresence("channel-1"), {
      wrapper: makeWrapper(queryClient),
    });

    await waitFor(() => expect(result.current.data).toEqual([]));
  });
});
