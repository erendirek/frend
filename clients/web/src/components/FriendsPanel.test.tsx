import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAcceptFriendRequest } from "../lib/useAcceptFriendRequest";
import { useDeclineFriendRequest } from "../lib/useDeclineFriendRequest";
import { useFriends } from "../lib/useFriends";
import { usePendingFriendRequests } from "../lib/usePendingFriendRequests";
import { useStartDm } from "../lib/useStartDm";
import { useUnfriend } from "../lib/useUnfriend";
import { useChatUiStore } from "../store/chatUiStore";
import FriendsPanel from "./FriendsPanel";

const navigateMock = vi.fn();

vi.mock("react-router-dom", async () => {
  const actual =
    await vi.importActual<typeof import("react-router-dom")>(
      "react-router-dom",
    );
  return { ...actual, useNavigate: () => navigateMock };
});
vi.mock("../lib/useFriends", () => ({ useFriends: vi.fn() }));
vi.mock("../lib/usePendingFriendRequests", () => ({
  usePendingFriendRequests: vi.fn(),
}));
vi.mock("../lib/useAcceptFriendRequest", () => ({
  useAcceptFriendRequest: vi.fn(),
}));
vi.mock("../lib/useDeclineFriendRequest", () => ({
  useDeclineFriendRequest: vi.fn(),
}));
vi.mock("../lib/useUnfriend", () => ({ useUnfriend: vi.fn() }));
vi.mock("../lib/useStartDm", () => ({ useStartDm: vi.fn() }));

function friendship(overrides: Record<string, unknown> = {}) {
  return {
    user: { id: "user-2", username: "bob", email: "b@example.com" },
    status: "pending",
    requested_by_me: false,
    created_at: "t",
    updated_at: "t",
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  useChatUiStore.setState({
    selectedGuildId: null,
    selectedChannelId: null,
    drafts: {},
    isAddFriendModalOpen: false,
  });
  vi.mocked(useFriends).mockReturnValue({
    data: [],
    isPending: false,
    isError: false,
  } as never);
  vi.mocked(usePendingFriendRequests).mockReturnValue({
    data: [],
    isPending: false,
    isError: false,
  } as never);
  vi.mocked(useAcceptFriendRequest).mockReturnValue({
    mutate: vi.fn(),
    isPending: false,
  } as never);
  vi.mocked(useDeclineFriendRequest).mockReturnValue({
    mutate: vi.fn(),
    isPending: false,
  } as never);
  vi.mocked(useUnfriend).mockReturnValue({
    mutate: vi.fn(),
    isPending: false,
  } as never);
  vi.mocked(useStartDm).mockReturnValue({
    mutate: vi.fn(),
    isPending: false,
  } as never);
});

describe("FriendsPanel", () => {
  it("shows an empty state when there are no requests or friends", () => {
    render(<FriendsPanel />);

    expect(screen.getByText("No pending requests.")).toBeInTheDocument();
    expect(
      screen.getByText("No friends yet — add one to start a conversation."),
    ).toBeInTheDocument();
  });

  it("accepts an incoming request", async () => {
    vi.mocked(usePendingFriendRequests).mockReturnValue({
      data: [friendship({ requested_by_me: false })],
      isPending: false,
      isError: false,
    } as never);
    const acceptMutate = vi.fn();
    vi.mocked(useAcceptFriendRequest).mockReturnValue({
      mutate: acceptMutate,
      isPending: false,
    } as never);
    const user = userEvent.setup();

    render(<FriendsPanel />);
    await user.click(screen.getByRole("button", { name: "Accept" }));

    expect(acceptMutate).toHaveBeenCalledWith("user-2");
  });

  it("cancels an outgoing request via decline", async () => {
    vi.mocked(usePendingFriendRequests).mockReturnValue({
      data: [friendship({ requested_by_me: true })],
      isPending: false,
      isError: false,
    } as never);
    const declineMutate = vi.fn();
    vi.mocked(useDeclineFriendRequest).mockReturnValue({
      mutate: declineMutate,
      isPending: false,
    } as never);
    const user = userEvent.setup();

    render(<FriendsPanel />);
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(declineMutate).toHaveBeenCalledWith("user-2");
  });

  it("starts a DM and navigates when messaging a friend", async () => {
    vi.mocked(useFriends).mockReturnValue({
      data: [friendship({ status: "accepted" })],
      isPending: false,
      isError: false,
    } as never);
    const startDmMutate = vi.fn(
      (_arg?: unknown, opts?: { onSuccess?: (dm: { id: string }) => void }) =>
        opts?.onSuccess?.({ id: "dm-1" }),
    );
    vi.mocked(useStartDm).mockReturnValue({
      mutate: startDmMutate,
      isPending: false,
    } as never);
    const user = userEvent.setup();

    render(<FriendsPanel />);
    await user.click(screen.getByRole("button", { name: "Message" }));

    expect(startDmMutate).toHaveBeenCalledWith("user-2", expect.anything());
    expect(navigateMock).toHaveBeenCalledWith("/app/dm/dm-1");
  });

  it("removes a friend", async () => {
    vi.mocked(useFriends).mockReturnValue({
      data: [friendship({ status: "accepted" })],
      isPending: false,
      isError: false,
    } as never);
    const unfriendMutate = vi.fn();
    vi.mocked(useUnfriend).mockReturnValue({
      mutate: unfriendMutate,
      isPending: false,
    } as never);
    const user = userEvent.setup();

    render(<FriendsPanel />);
    await user.click(screen.getByRole("button", { name: "Remove" }));

    expect(unfriendMutate).toHaveBeenCalledWith("user-2");
  });

  it("opens the add friend modal", async () => {
    const user = userEvent.setup();
    render(<FriendsPanel />);

    await user.click(screen.getByRole("button", { name: "Add friend" }));

    expect(useChatUiStore.getState().isAddFriendModalOpen).toBe(true);
  });
});
