import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "../lib/toast";
import { useSendFriendRequest } from "../lib/useSendFriendRequest";
import { useUserLookup } from "../lib/useUserLookup";
import { useChatUiStore } from "../store/chatUiStore";
import AddFriendModal from "./AddFriendModal";

vi.mock("../lib/useUserLookup", () => ({
  useUserLookup: vi.fn(),
}));
vi.mock("../lib/useSendFriendRequest", () => ({
  useSendFriendRequest: vi.fn(),
}));
vi.mock("../lib/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

function mockUserLookup(
  overrides: Partial<ReturnType<typeof useUserLookup>> = {},
) {
  vi.mocked(useUserLookup).mockReturnValue({
    data: undefined,
    isFetching: false,
    isSuccess: false,
    ...overrides,
  } as never);
}

function mockSendFriendRequest(
  overrides: Partial<ReturnType<typeof useSendFriendRequest>> = {},
) {
  const mutate = vi.fn(
    (_arg?: unknown, opts?: { onSuccess?: () => void }) => opts?.onSuccess?.(),
  );
  vi.mocked(useSendFriendRequest).mockReturnValue({
    mutate,
    isPending: false,
    isError: false,
    ...overrides,
  } as never);
  return { mutate };
}

beforeEach(() => {
  vi.clearAllMocks();
  useChatUiStore.setState({
    selectedGuildId: null,
    selectedChannelId: null,
    drafts: {},
    isAddFriendModalOpen: false,
  });
});

describe("AddFriendModal", () => {
  it("renders nothing when closed", () => {
    mockUserLookup();
    mockSendFriendRequest();
    const { container } = render(<AddFriendModal />);

    expect(container).toBeEmptyDOMElement();
  });

  it("shows the looked-up user and sends a friend request on click", async () => {
    mockUserLookup({
      data: { id: "user-2", username: "bob", email: "b@example.com" },
      isSuccess: true,
    });
    const { mutate } = mockSendFriendRequest();
    useChatUiStore.getState().openModal("addFriend");
    const user = userEvent.setup();

    render(<AddFriendModal />);
    expect(
      screen.getByRole("dialog", { name: "Add friend" }),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText("Username"), "bob");
    await user.click(screen.getByRole("button", { name: "Send request" }));

    expect(mutate).toHaveBeenCalledWith("user-2", expect.anything());
  });

  it("shows a no-user-found message when the lookup succeeds with no match", async () => {
    mockUserLookup({ data: null, isSuccess: true });
    mockSendFriendRequest();
    useChatUiStore.getState().openModal("addFriend");
    const user = userEvent.setup();

    render(<AddFriendModal />);
    await user.type(screen.getByLabelText("Username"), "nobody");

    expect(screen.getByText("No user found.")).toBeInTheDocument();
  });

  it("shows a toast and closes the modal once the request succeeds", async () => {
    mockUserLookup({
      data: { id: "user-2", username: "bob", email: "b@example.com" },
      isSuccess: true,
    });
    mockSendFriendRequest();
    useChatUiStore.getState().openModal("addFriend");
    const user = userEvent.setup();

    render(<AddFriendModal />);
    await user.click(screen.getByRole("button", { name: "Send request" }));

    expect(toast.success).toHaveBeenCalledWith("Friend request sent");
    expect(useChatUiStore.getState().isAddFriendModalOpen).toBe(false);
  });
});
