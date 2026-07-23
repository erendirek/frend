import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "./apiClient";
import { useStartDm } from "./useStartDm";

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

describe("useStartDm", () => {
  it("starts a DM and invalidates the DM channel list", async () => {
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    vi.mocked(apiClient.POST).mockResolvedValue({
      data: {
        id: "dm-1",
        other_user: { id: "user-2", username: "bob", email: "bob@example.com" },
        created_at: "2026-01-01T00:00:00Z",
      },
      error: undefined,
      response: new Response(),
    } as never);

    const { result } = renderHook(() => useStartDm(), { wrapper });
    result.current.mutate("user-2");

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiClient.POST).toHaveBeenCalledWith("/dms", {
      body: { user_id: "user-2" },
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["dms"] });
  });
});
