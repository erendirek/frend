import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "./apiClient";
import { useAuthStore } from "../store/authStore";
import { useGuilds } from "./useGuilds";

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
  useAuthStore.setState({ accessToken: "token-1", refreshToken: "refresh-1" });
});

describe("useGuilds", () => {
  it("fetches the guild list when authenticated", async () => {
    const guilds = [
      {
        id: "guild-1",
        name: "Test Guild",
        owner_id: "user-1",
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
      },
    ];
    vi.mocked(apiClient.GET).mockResolvedValue({
      data: guilds,
      error: undefined,
      response: new Response(),
    } as never);

    const { result } = renderHook(() => useGuilds(), { wrapper });

    await waitFor(() => expect(result.current.data).toEqual(guilds));
    expect(apiClient.GET).toHaveBeenCalledWith("/guilds", {});
  });

  it("does not fetch when there is no access token", () => {
    useAuthStore.setState({ accessToken: null, refreshToken: null });

    renderHook(() => useGuilds(), { wrapper });

    expect(apiClient.GET).not.toHaveBeenCalled();
  });
});
