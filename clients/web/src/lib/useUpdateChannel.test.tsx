import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "./apiClient";
import { useUpdateChannel } from "./useUpdateChannel";

vi.mock("./apiClient", () => ({
  apiClient: { PATCH: vi.fn() },
}));

let queryClient: QueryClient;

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  vi.clearAllMocks();
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

describe("useUpdateChannel", () => {
  it("renames a channel and invalidates that guild's channel list", async () => {
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    vi.mocked(apiClient.PATCH).mockResolvedValue({
      data: {
        id: "channel-1",
        guild_id: "guild-1",
        name: "renamed",
        created_at: "2026-01-01T00:00:00Z",
      },
      error: undefined,
      response: new Response(),
    } as never);

    const { result } = renderHook(() => useUpdateChannel("guild-1", "channel-1"), { wrapper });
    result.current.mutate("renamed");

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiClient.PATCH).toHaveBeenCalledWith("/guilds/{guild_id}/channels/{channel_id}", {
      params: { path: { guild_id: "guild-1", channel_id: "channel-1" } },
      body: { name: "renamed" },
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["guilds", "guild-1", "channels"] });
  });
});
