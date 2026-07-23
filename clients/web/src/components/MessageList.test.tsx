import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { useMessages } from "../lib/useMessages";
import MessageList from "./MessageList";

vi.mock("../lib/useMessages", () => ({
  useMessages: vi.fn(),
  messagesQueryKey: (channelId: string) => ["channels", channelId, "messages"],
}));

vi.mock("../lib/apiClient", () => ({
  apiClient: { GET: vi.fn() },
}));

const newestPage = [
  { id: "msg-3", channel_id: "channel-1", user_id: "user-1", username: "alice", content: "third", created_at: "2026-01-01T00:00:02Z" },
  { id: "msg-2", channel_id: "channel-1", user_id: "user-1", username: "alice", content: "second", created_at: "2026-01-01T00:00:01Z" },
  { id: "msg-1", channel_id: "channel-1", user_id: "user-1", username: "alice", content: "first", created_at: "2026-01-01T00:00:00Z" },
];
function mockUseMessages(overrides: Partial<ReturnType<typeof useMessages>> = {}) {
  vi.mocked(useMessages).mockReturnValue({
    data: { pages: [newestPage], pageParams: [undefined] },
    isPending: false,
    isError: false,
    fetchNextPage: vi.fn().mockResolvedValue(undefined),
    hasNextPage: true,
    isFetchingNextPage: false,
    ...overrides,
  } as never);
}

function renderMessageList() {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MessageList channelId="channel-1" />
    </QueryClientProvider>,
  );
}

beforeAll(() => {
  // @tanstack/react-virtual reads offsetWidth/offsetHeight synchronously to
  // measure the scroll container (see virtual-core's observeElementRect) —
  // jsdom otherwise reports 0, which would make it render zero virtual items.
  for (const prop of ["clientHeight", "clientWidth", "offsetHeight", "offsetWidth"]) {
    Object.defineProperty(HTMLElement.prototype, prop, {
      configurable: true,
      value: prop.endsWith("Width") ? 800 : 600,
    });
  }
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe("MessageList", () => {
  it("renders messages oldest-to-newest, top to bottom", () => {
    mockUseMessages();

    renderMessageList();

    const contents = screen.getAllByText(/first|second|third/).map((el) => el.textContent);
    expect(contents).toEqual(["first", "second", "third"]);
  });

  it("shows a loading state", () => {
    mockUseMessages({ isPending: true, data: undefined });

    renderMessageList();

    expect(screen.getByText("Loading messages…")).toBeInTheDocument();
  });

  it("shows an error state", () => {
    mockUseMessages({ isError: true, data: undefined });

    renderMessageList();

    expect(screen.getByText("Failed to load messages.")).toBeInTheDocument();
  });

  it("marks an optimistic message as sending", () => {
    mockUseMessages({
      data: {
        pages: [[{ ...newestPage[0], id: "optimistic-abc" }, newestPage[1]]],
        pageParams: [undefined],
      },
    });

    renderMessageList();

    expect(screen.getByText("Sending…")).toBeInTheDocument();
  });

  it("fetches older messages when scrolled near the top", () => {
    const fetchNextPage = vi.fn().mockResolvedValue(undefined);
    mockUseMessages({ fetchNextPage });

    renderMessageList();
    const container = screen.getByTestId("message-list");
    Object.defineProperty(container, "scrollHeight", { value: 2000, configurable: true });
    container.scrollTop = 20;

    fireEvent.scroll(container);

    expect(fetchNextPage).toHaveBeenCalledOnce();
  });

  it("does not fetch older messages when there is no next page", () => {
    const fetchNextPage = vi.fn();
    mockUseMessages({ fetchNextPage, hasNextPage: false });

    renderMessageList();
    const container = screen.getByTestId("message-list");
    Object.defineProperty(container, "scrollHeight", { value: 2000, configurable: true });
    container.scrollTop = 20;

    fireEvent.scroll(container);

    expect(fetchNextPage).not.toHaveBeenCalled();
  });

  it("does not fetch older messages when scrolled away from the top", () => {
    const fetchNextPage = vi.fn();
    mockUseMessages({ fetchNextPage });

    renderMessageList();
    const container = screen.getByTestId("message-list");
    Object.defineProperty(container, "scrollHeight", { value: 2000, configurable: true });
    container.scrollTop = 500;

    fireEvent.scroll(container);

    expect(fetchNextPage).not.toHaveBeenCalled();
  });

  it("shows a day divider above the first message", () => {
    mockUseMessages();

    renderMessageList();

    expect(screen.getAllByTestId("date-divider")).toHaveLength(1);
  });

  it("shows a Today divider for messages sent today", () => {
    const now = new Date().toISOString();
    mockUseMessages({
      data: {
        pages: [[{ ...newestPage[0], created_at: now }]],
        pageParams: [undefined],
      },
    });

    renderMessageList();

    expect(screen.getByText("Today")).toBeInTheDocument();
  });

  it("groups consecutive same-author messages, hiding the repeated author name", () => {
    mockUseMessages();

    renderMessageList();

    expect(screen.getAllByText("alice")).toHaveLength(1);
  });
});
