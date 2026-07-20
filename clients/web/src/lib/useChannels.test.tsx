import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "./apiClient";
import { useChannels } from "./useChannels";

vi.mock("./apiClient", () => ({
  apiClient: { GET: vi.fn() },
}));

function wrapper({ children }: { children: ReactNode }) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("useChannels", () => {
  it("fetches channels for the given guild", async () => {
    const channels = [
      {
        id: "channel-1",
        guild_id: "guild-1",
        name: "general",
        created_at: "2026-01-01T00:00:00Z",
      },
    ];
    vi.mocked(apiClient.GET).mockResolvedValue({
      data: channels,
      error: undefined,
      response: new Response(),
    } as never);

    const { result } = renderHook(() => useChannels("guild-1"), { wrapper });

    await waitFor(() => expect(result.current.data).toEqual(channels));
    expect(apiClient.GET).toHaveBeenCalledWith("/guilds/{guild_id}/channels", {
      params: { path: { guild_id: "guild-1" } },
    });
  });

  it("does not fetch when no guild is selected", () => {
    renderHook(() => useChannels(null), { wrapper });

    expect(apiClient.GET).not.toHaveBeenCalled();
  });
});
