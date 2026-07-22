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

describe("MemberListPanel", () => {
  it("shows a loading state", () => {
    mockMembers({ isPending: true });

    render(<MemberListPanel guildId="guild-1" />);

    expect(screen.getByText("Loading…")).toBeInTheDocument();
  });

  it("shows an error state", () => {
    mockMembers({ isError: true });

    render(<MemberListPanel guildId="guild-1" />);

    expect(screen.getByText("Failed to load members.")).toBeInTheDocument();
  });

  it("renders each member's username, labeling the owner", () => {
    mockMembers({
      data: [
        { user_id: "user-1", username: "alice", role: "owner", joined_at: "t" },
        { user_id: "user-2", username: "bob", role: "member", joined_at: "t" },
      ],
    });

    render(<MemberListPanel guildId="guild-1" />);

    expect(screen.getByText("alice")).toBeInTheDocument();
    expect(screen.getByText("bob")).toBeInTheDocument();
    expect(screen.getByText("Owner")).toBeInTheDocument();
  });

  it("fetches members for the given guild", () => {
    mockMembers();

    render(<MemberListPanel guildId="guild-1" />);

    expect(useGuildMembers).toHaveBeenCalledWith("guild-1");
  });
});
