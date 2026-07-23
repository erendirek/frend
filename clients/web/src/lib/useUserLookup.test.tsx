import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "./apiClient";
import { useUserLookup } from "./useUserLookup";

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

describe("useUserLookup", () => {
  it("looks up an exact username", async () => {
    const user = { id: "user-2", username: "bob", email: "bob@example.com" };
    vi.mocked(apiClient.GET).mockResolvedValue({
      data: user,
      error: undefined,
      response: new Response(),
    } as never);

    const { result } = renderHook(() => useUserLookup("bob"), { wrapper });

    await waitFor(() => expect(result.current.data).toEqual(user));
    expect(apiClient.GET).toHaveBeenCalledWith("/users/lookup", {
      params: { query: { username: "bob" } },
    });
  });

  it("resolves to null when no user is found", async () => {
    vi.mocked(apiClient.GET).mockResolvedValue({
      data: undefined,
      error: { error: "not found" },
      response: new Response(),
    } as never);

    const { result } = renderHook(() => useUserLookup("nobody"), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });

  it("does not fetch for a blank username", () => {
    renderHook(() => useUserLookup("   "), { wrapper });

    expect(apiClient.GET).not.toHaveBeenCalled();
  });
});
