import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "./apiClient";
import { useCreateGuild } from "./useCreateGuild";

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

describe("useCreateGuild", () => {
  it("creates a guild and invalidates the guild list", async () => {
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    vi.mocked(apiClient.POST).mockResolvedValue({
      data: {
        id: "guild-1",
        name: "New Guild",
        owner_id: "user-1",
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
      },
      error: undefined,
      response: new Response(),
    } as never);

    const { result } = renderHook(() => useCreateGuild(), { wrapper });
    result.current.mutate("New Guild");

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiClient.POST).toHaveBeenCalledWith("/guilds", { body: { name: "New Guild" } });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["guilds"] });
  });
});
