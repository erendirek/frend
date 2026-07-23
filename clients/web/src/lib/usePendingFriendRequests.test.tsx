import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "./apiClient";
import { useAuthStore } from "../store/authStore";
import { usePendingFriendRequests } from "./usePendingFriendRequests";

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

describe("usePendingFriendRequests", () => {
  it("fetches pending requests when authenticated", async () => {
    const requests = [
      {
        user: { id: "user-2", username: "bob", email: "bob@example.com" },
        status: "pending",
        requested_by_me: false,
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
      },
    ];
    vi.mocked(apiClient.GET).mockResolvedValue({
      data: requests,
      error: undefined,
      response: new Response(),
    } as never);

    const { result } = renderHook(() => usePendingFriendRequests(), {
      wrapper,
    });

    await waitFor(() => expect(result.current.data).toEqual(requests));
    expect(apiClient.GET).toHaveBeenCalledWith("/friends/requests", {});
  });

  it("does not fetch when there is no access token", () => {
    useAuthStore.setState({ accessToken: null, refreshToken: null });

    renderHook(() => usePendingFriendRequests(), { wrapper });

    expect(apiClient.GET).not.toHaveBeenCalled();
  });
});
