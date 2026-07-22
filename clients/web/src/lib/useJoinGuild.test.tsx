import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "./apiClient";
import { useJoinGuild } from "./useJoinGuild";

vi.mock("./apiClient", () => ({
  apiClient: { POST: vi.fn() },
}));

let queryClient: QueryClient;

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  vi.clearAllMocks();
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

describe("useJoinGuild", () => {
  it("joins a guild by id and invalidates the guild list", async () => {
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    vi.mocked(apiClient.POST).mockResolvedValue({
      data: {
        user_id: "user-1",
        username: "alice",
        role: "member",
        joined_at: "2026-01-01T00:00:00Z",
      },
      error: undefined,
      response: new Response(),
    } as never);

    const { result } = renderHook(() => useJoinGuild(), { wrapper });
    result.current.mutate("guild-1");

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiClient.POST).toHaveBeenCalledWith("/guilds/{guild_id}/join", {
      params: { path: { guild_id: "guild-1" } },
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["guilds"] });
  });
});
