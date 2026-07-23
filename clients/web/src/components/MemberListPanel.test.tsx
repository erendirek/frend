import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useGuildMembers } from "../lib/useGuildMembers";
import MemberListPanel from "./MemberListPanel";

vi.mock("../lib/useGuildMembers", () => ({
  useGuildMembers: vi.fn(),
}));

function mockMembers(overrides: Partial<ReturnType<typeof useGuildMembers>> = {}) {
  vi.mocked(useGuildMembers).mockReturnValue({
    data: undefined,
    isPending: false,
    isError: false,
    ...overrides,
  } as never);
}

function renderPanel(queryClient = new QueryClient()) {
  return render(
    <QueryClientProvider client={queryClient}>
      <MemberListPanel guildId="guild-1" channelId="channel-1" />
    </QueryClientProvider>,
  );
}

describe("MemberListPanel", () => {
  it("shows a loading state", () => {
    mockMembers({ isPending: true });

    renderPanel();

    expect(screen.getByText("Loading…")).toBeInTheDocument();
  });

  it("shows an error state", () => {
    mockMembers({ isError: true });

    renderPanel();

    expect(screen.getByText("Failed to load members.")).toBeInTheDocument();
  });

  it("renders each member's username, labeling the owner", () => {
    mockMembers({
      data: [
        { user_id: "user-1", username: "alice", role: "owner", joined_at: "t" },
        { user_id: "user-2", username: "bob", role: "member", joined_at: "t" },
      ],
    });

    renderPanel();

    expect(screen.getByText("alice")).toBeInTheDocument();
    expect(screen.getByText("bob")).toBeInTheDocument();
    expect(screen.getByText("Owner")).toBeInTheDocument();
  });

  it("fetches members for the given guild", () => {
    mockMembers();

    renderPanel();

    expect(useGuildMembers).toHaveBeenCalledWith("guild-1");
  });

  it("shows a presence dot only for members currently in the channel", () => {
    mockMembers({
      data: [
        { user_id: "user-1", username: "alice", role: "owner", joined_at: "t" },
        { user_id: "user-2", username: "bob", role: "member", joined_at: "t" },
      ],
    });
    const queryClient = new QueryClient();
    queryClient.setQueryData(["channels", "channel-1", "presence"], ["user-1"]);

    renderPanel(queryClient);

    expect(screen.getAllByTestId("presence-dot")).toHaveLength(1);
  });
});
