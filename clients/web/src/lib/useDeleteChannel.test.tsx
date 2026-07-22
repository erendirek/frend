import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "./apiClient";
import { useDeleteChannel } from "./useDeleteChannel";

vi.mock("./apiClient", () => ({
  apiClient: { DELETE: vi.fn() },
}));

let queryClient: QueryClient;

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  vi.clearAllMocks();
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

describe("useDeleteChannel", () => {
  it("deletes a channel and invalidates that guild's channel list", async () => {
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    vi.mocked(apiClient.DELETE).mockResolvedValue({
      data: undefined,
      error: undefined,
      response: new Response(),
    } as never);

    const { result } = renderHook(() => useDeleteChannel("guild-1", "channel-1"), { wrapper });
    result.current.mutate();

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiClient.DELETE).toHaveBeenCalledWith("/guilds/{guild_id}/channels/{channel_id}", {
      params: { path: { guild_id: "guild-1", channel_id: "channel-1" } },
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["guilds", "guild-1", "channels"] });
  });
});
