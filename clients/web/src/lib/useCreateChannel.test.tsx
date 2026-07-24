import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "./apiClient";
import { useCreateChannel } from "./useCreateChannel";

vi.mock("./apiClient", () => ({
  apiClient: { POST: vi.fn() },
}));

let queryClient: QueryClient;

function wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
});

describe("useCreateChannel", () => {
  it("creates a channel and invalidates that guild's channel list", async () => {
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    vi.mocked(apiClient.POST).mockResolvedValue({
      data: {
        id: "channel-1",
        guild_id: "guild-1",
        name: "general",
        created_at: "2026-01-01T00:00:00Z",
      },
      error: undefined,
      response: new Response(),
    } as never);

    const { result } = renderHook(() => useCreateChannel("guild-1"), {
      wrapper,
    });
    result.current.mutate({ name: "general" });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiClient.POST).toHaveBeenCalledWith("/guilds/{guild_id}/channels", {
      params: { path: { guild_id: "guild-1" } },
      body: { name: "general", kind: undefined },
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["guilds", "guild-1", "channels"],
    });
  });

  it("passes the kind through when creating a voice channel", async () => {
    vi.mocked(apiClient.POST).mockResolvedValue({
      data: {
        id: "channel-2",
        guild_id: "guild-1",
        name: "lounge",
        kind: "voice",
        created_at: "2026-01-01T00:00:00Z",
      },
      error: undefined,
      response: new Response(),
    } as never);

    const { result } = renderHook(() => useCreateChannel("guild-1"), {
      wrapper,
    });
    result.current.mutate({ name: "lounge", kind: "voice" });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiClient.POST).toHaveBeenCalledWith("/guilds/{guild_id}/channels", {
      params: { path: { guild_id: "guild-1" } },
      body: { name: "lounge", kind: "voice" },
    });
  });
});
