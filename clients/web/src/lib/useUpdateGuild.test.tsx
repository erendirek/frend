import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "./apiClient";
import { useUpdateGuild } from "./useUpdateGuild";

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

describe("useUpdateGuild", () => {
  it("renames a guild and invalidates the guild list", async () => {
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    vi.mocked(apiClient.PATCH).mockResolvedValue({
      data: {
        id: "guild-1",
        name: "Renamed Guild",
        owner_id: "user-1",
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
      },
      error: undefined,
      response: new Response(),
    } as never);

    const { result } = renderHook(() => useUpdateGuild("guild-1"), { wrapper });
    result.current.mutate("Renamed Guild");

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiClient.PATCH).toHaveBeenCalledWith("/guilds/{guild_id}", {
      params: { path: { guild_id: "guild-1" } },
      body: { name: "Renamed Guild" },
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["guilds"] });
  });
});
