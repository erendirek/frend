import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "./apiClient";
import { useUserSearch } from "./useUserSearch";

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
});

describe("useUserSearch", () => {
  it("searches users by the trimmed query", async () => {
    const users = [{ id: "user-2", username: "bob", email: "bob@example.com" }];
    vi.mocked(apiClient.GET).mockResolvedValue({
      data: users,
      error: undefined,
      response: new Response(),
    } as never);

    const { result } = renderHook(() => useUserSearch("  bob  "), { wrapper });

    await waitFor(() => expect(result.current.data).toEqual(users));
    expect(apiClient.GET).toHaveBeenCalledWith("/users/search", {
      params: { query: { q: "bob" } },
    });
  });

  it("does not search on a blank query", () => {
    renderHook(() => useUserSearch("   "), { wrapper });

    expect(apiClient.GET).not.toHaveBeenCalled();
  });
});
