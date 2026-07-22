import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "./apiClient";
import { useGuildMembers } from "./useGuildMembers";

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

describe("useGuildMembers", () => {
  it("fetches members for the given guild", async () => {
    const members = [
      {
        user_id: "user-1",
        username: "alice",
        role: "owner",
        joined_at: "2026-01-01T00:00:00Z",
      },
    ];
    vi.mocked(apiClient.GET).mockResolvedValue({
      data: members,
      error: undefined,
      response: new Response(),
    } as never);

    const { result } = renderHook(() => useGuildMembers("guild-1"), { wrapper });

    await waitFor(() => expect(result.current.data).toEqual(members));
    expect(apiClient.GET).toHaveBeenCalledWith("/guilds/{guild_id}/members", {
      params: { path: { guild_id: "guild-1" } },
    });
  });

  it("does not fetch when no guild is selected", () => {
    renderHook(() => useGuildMembers(null), { wrapper });

    expect(apiClient.GET).not.toHaveBeenCalled();
  });
});
