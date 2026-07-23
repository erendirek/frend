import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "./apiClient";
import { useSendFriendRequest } from "./useSendFriendRequest";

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

describe("useSendFriendRequest", () => {
  it("sends a friend request and invalidates friends/requests caches", async () => {
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    vi.mocked(apiClient.POST).mockResolvedValue({
      data: {
        user: { id: "user-2", username: "bob", email: "bob@example.com" },
        status: "pending",
        requested_by_me: true,
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
      },
      error: undefined,
      response: new Response(),
    } as never);

    const { result } = renderHook(() => useSendFriendRequest(), { wrapper });
    result.current.mutate("user-2");

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiClient.POST).toHaveBeenCalledWith("/friends/requests", {
      body: { user_id: "user-2" },
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["friends", "requests"],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["friends"] });
  });
});
