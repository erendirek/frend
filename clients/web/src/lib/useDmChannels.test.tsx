import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "./apiClient";
import { useAuthStore } from "../store/authStore";
import { useDmChannels } from "./useDmChannels";

vi.mock("./apiClient", () => ({
  apiClient: { GET: vi.fn() },
}));

function wrapper({ children }: { children: ReactNode }) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({ accessToken: "token-1", refreshToken: "refresh-1" });
});

describe("useDmChannels", () => {
  it("fetches DM channels when authenticated", async () => {
    const dms = [
      {
        id: "dm-1",
        other_user: { id: "user-2", username: "bob", email: "bob@example.com" },
        created_at: "2026-01-01T00:00:00Z",
      },
    ];
    vi.mocked(apiClient.GET).mockResolvedValue({
      data: dms,
      error: undefined,
      response: new Response(),
    } as never);

    const { result } = renderHook(() => useDmChannels(), { wrapper });

    await waitFor(() => expect(result.current.data).toEqual(dms));
    expect(apiClient.GET).toHaveBeenCalledWith("/dms", {});
  });

  it("does not fetch when there is no access token", () => {
    useAuthStore.setState({ accessToken: null, refreshToken: null });

    renderHook(() => useDmChannels(), { wrapper });

    expect(apiClient.GET).not.toHaveBeenCalled();
  });
});
