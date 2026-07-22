import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "./apiClient";
import { messagesQueryKey, type Message } from "./useMessages";
import { useSendMessage } from "./useSendMessage";

vi.mock("./apiClient", () => ({
  apiClient: { POST: vi.fn() },
}));

const key = messagesQueryKey("channel-1");
const existing: Message = {
  id: "msg-1",
  channel_id: "channel-1",
  user_id: "user-1",
  username: "alice",
  content: "hi",
  created_at: "2026-01-01T00:00:00Z",
};

let queryClient: QueryClient;

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

function seedCache() {
  queryClient.setQueryData(key, { pages: [[existing]], pageParams: [undefined] });
  queryClient.setQueryData(["me"], { id: "user-1", username: "alice", email: "a@example.com" });
}

function pageZero() {
  return queryClient.getQueryData<{ pages: Message[][] }>(key)?.pages[0];
}

beforeEach(() => {
  vi.clearAllMocks();
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  seedCache();
});

describe("useSendMessage", () => {
  it("inserts an optimistic message immediately, before the request resolves", async () => {
    let resolvePost!: (value: unknown) => void;
    vi.mocked(apiClient.POST).mockReturnValue(
      new Promise((resolve) => {
        resolvePost = resolve;
      }) as never,
    );

    const { result } = renderHook(() => useSendMessage("channel-1"), { wrapper });
    result.current.mutate("hello");

    await waitFor(() => expect(pageZero()).toHaveLength(2));
    const [optimistic] = pageZero()!;
    expect(optimistic.content).toBe("hello");
    expect(optimistic.user_id).toBe("user-1");
    expect(optimistic.id).toMatch(/^optimistic-/);

    resolvePost({
      data: { id: "msg-2", channel_id: "channel-1", user_id: "user-1", content: "hello", created_at: "t2" },
      error: undefined,
      response: new Response(),
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
  });

  it("replaces the optimistic message with the server response on success", async () => {
    vi.mocked(apiClient.POST).mockResolvedValue({
      data: { id: "msg-2", channel_id: "channel-1", user_id: "user-1", content: "hello", created_at: "t2" },
      error: undefined,
      response: new Response(),
    } as never);

    const { result } = renderHook(() => useSendMessage("channel-1"), { wrapper });
    result.current.mutate("hello");

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    const page = pageZero()!;
    expect(page).toHaveLength(2);
    expect(page.some((m) => m.id.startsWith("optimistic-"))).toBe(false);
    expect(page.find((m) => m.id === "msg-2")).toBeTruthy();
  });

  it("converges to one copy when the WS broadcast inserts the real message before the POST resolves", async () => {
    let resolvePost!: (value: unknown) => void;
    vi.mocked(apiClient.POST).mockReturnValue(
      new Promise((resolve) => {
        resolvePost = resolve;
      }) as never,
    );

    const { result } = renderHook(() => useSendMessage("channel-1"), { wrapper });
    result.current.mutate("hello");
    await waitFor(() => expect(pageZero()).toHaveLength(2));

    const realMessage: Message = {
      id: "msg-2",
      channel_id: "channel-1",
      user_id: "user-1",
      username: "alice",
      content: "hello",
      created_at: "t2",
    };
    // Simulate the gateway's MESSAGE_CREATE handler prepending the real message
    // (see lib/gateway.ts's applyMessageCreate) while the POST is still in flight.
    queryClient.setQueryData(key, (old: { pages: Message[][]; pageParams: unknown[] }) => ({
      ...old,
      pages: [[realMessage, ...old.pages[0]], ...old.pages.slice(1)],
    }));
    expect(pageZero()).toHaveLength(3);

    resolvePost({ data: realMessage, error: undefined, response: new Response() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    const page = pageZero()!;
    expect(page).toHaveLength(2);
    expect(page.filter((m) => m.id === "msg-2")).toHaveLength(1);
    expect(page.some((m) => m.id.startsWith("optimistic-"))).toBe(false);
  });

  it("rolls back to the previous cache state on error", async () => {
    vi.mocked(apiClient.POST).mockResolvedValue({
      data: undefined,
      error: { error: "failed" },
      response: new Response(),
    } as never);

    const { result } = renderHook(() => useSendMessage("channel-1"), { wrapper });
    result.current.mutate("hello");

    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(pageZero()).toEqual([existing]);
  });
});
