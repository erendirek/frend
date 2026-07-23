import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "../lib/apiClient";
import { useAuthStore } from "../store/authStore";
import MessageItem from "./MessageItem";

vi.mock("../lib/apiClient", () => ({
  apiClient: { GET: vi.fn() },
}));

function renderMessageItem(
  message: Parameters<typeof MessageItem>[0]["message"],
  isGroupStart = true,
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MessageItem message={message} isGroupStart={isGroupStart} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({ accessToken: "access-1", refreshToken: "refresh-1" });
  vi.mocked(apiClient.GET).mockResolvedValue({
    data: { id: "user-1", username: "alice", email: "alice@example.com" },
    error: undefined,
    response: new Response(),
  } as never);
});

describe("MessageItem", () => {
  it("labels the current user's own message as You", async () => {
    renderMessageItem({
      id: "msg-1",
      channel_id: "channel-1",
      user_id: "user-1",
      username: "alice",
      content: "hi",
      created_at: "2026-01-01T00:00:00Z",
    });

    expect(await screen.findByText("You")).toBeInTheDocument();
  });

  it("shows the real username for another member's message", async () => {
    renderMessageItem({
      id: "msg-2",
      channel_id: "channel-1",
      user_id: "user-2",
      username: "bob",
      content: "hey",
      created_at: "2026-01-01T00:00:01Z",
    });

    expect(await screen.findByText("bob")).toBeInTheDocument();
  });

  it("hides the avatar, author, and time when it's not a group start", async () => {
    renderMessageItem(
      {
        id: "msg-3",
        channel_id: "channel-1",
        user_id: "user-2",
        username: "bob",
        content: "still typing",
        created_at: "2026-01-01T00:00:02Z",
      },
      false,
    );

    expect(await screen.findByText("still typing")).toBeInTheDocument();
    expect(screen.queryByText("bob")).not.toBeInTheDocument();
  });
});
