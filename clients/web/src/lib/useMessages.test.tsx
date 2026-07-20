import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "./apiClient";
import { useMessages } from "./useMessages";

vi.mock("./apiClient", () => ({
  apiClient: { GET: vi.fn() },
}));

function wrapper({ children }: { children: ReactNode }) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

const newestPage = [
  { id: "msg-3", channel_id: "channel-1", user_id: "user-1", content: "third", created_at: "2026-01-01T00:00:02Z" },
  { id: "msg-2", channel_id: "channel-1", user_id: "user-1", content: "second", created_at: "2026-01-01T00:00:01Z" },
];
const olderPage = [
  { id: "msg-1", channel_id: "channel-1", user_id: "user-1", content: "first", created_at: "2026-01-01T00:00:00Z" },
];

beforeEach(() => {
  vi.clearAllMocks();
});

describe("useMessages", () => {
  it("loads the newest page first, with no cursor", async () => {
    vi.mocked(apiClient.GET).mockResolvedValue({
      data: newestPage,
      error: undefined,
      response: new Response(),
    } as never);

    const { result } = renderHook(() => useMessages("channel-1"), { wrapper });

    await waitFor(() => expect(result.current.data?.pages).toEqual([newestPage]));
    expect(apiClient.GET).toHaveBeenCalledWith("/channels/{channel_id}/messages", {
      params: {
        path: { channel_id: "channel-1" },
        query: { limit: 50, before: undefined },
      },
    });
  });

  it("fetches older messages using the last message id in the last page as the cursor", async () => {
    vi.mocked(apiClient.GET).mockResolvedValueOnce({
      data: newestPage,
      error: undefined,
      response: new Response(),
    } as never);

    const { result } = renderHook(() => useMessages("channel-1"), { wrapper });
    await waitFor(() => expect(result.current.data?.pages).toEqual([newestPage]));

    vi.mocked(apiClient.GET).mockResolvedValueOnce({
      data: olderPage,
      error: undefined,
      response: new Response(),
    } as never);

    await result.current.fetchNextPage();

    await waitFor(() => expect(result.current.data?.pages).toEqual([newestPage, olderPage]));
    expect(apiClient.GET).toHaveBeenLastCalledWith("/channels/{channel_id}/messages", {
      params: {
        path: { channel_id: "channel-1" },
        query: { limit: 50, before: "msg-2" },
      },
    });
  });

  it("does not fetch when no channel is selected", () => {
    renderHook(() => useMessages(null), { wrapper });

    expect(apiClient.GET).not.toHaveBeenCalled();
  });
});
