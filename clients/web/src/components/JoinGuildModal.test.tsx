import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "../lib/toast";
import { useJoinGuild } from "../lib/useJoinGuild";
import { useChatUiStore } from "../store/chatUiStore";
import JoinGuildModal from "./JoinGuildModal";

vi.mock("../lib/useJoinGuild", () => ({
  useJoinGuild: vi.fn(),
}));
vi.mock("../lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function mockJoinGuild(overrides: Partial<ReturnType<typeof useJoinGuild>> = {}) {
  const mutate = vi.fn((_arg?: unknown, opts?: { onSuccess?: () => void }) => opts?.onSuccess?.());
  vi.mocked(useJoinGuild).mockReturnValue({
    mutate,
    isPending: false,
    isError: false,
    ...overrides,
  } as never);
  return mutate;
}

beforeEach(() => {
  vi.clearAllMocks();
  useChatUiStore.setState({
    selectedGuildId: null,
    selectedChannelId: null,
    drafts: {},
    isCreateGuildModalOpen: false,
    isCreateChannelModalOpen: false,
    isJoinGuildModalOpen: false,
    isGuildSettingsModalOpen: false,
    isChannelSettingsModalOpen: false,
    isSidebarOverlayOpen: false,
  });
});

describe("JoinGuildModal", () => {
  it("renders nothing when closed", () => {
    mockJoinGuild();
    const { container } = render(<JoinGuildModal />);

    expect(container).toBeEmptyDOMElement();
  });

  it("submits the entered guild id when open", async () => {
    const mutate = mockJoinGuild();
    useChatUiStore.getState().openModal("joinGuild");
    const user = userEvent.setup();

    render(<JoinGuildModal />);
    expect(screen.getByRole("dialog", { name: "Join a server" })).toBeInTheDocument();
    await user.type(screen.getByLabelText("Guild ID"), "guild-42");
    await user.click(screen.getByRole("button", { name: "Join" }));

    expect(mutate).toHaveBeenCalledWith("guild-42", expect.anything());
    expect(toast.success).toHaveBeenCalledWith("Joined guild");
  });

  it("closes the modal when Cancel is clicked", async () => {
    mockJoinGuild();
    useChatUiStore.getState().openModal("joinGuild");
    const user = userEvent.setup();

    render(<JoinGuildModal />);
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(useChatUiStore.getState().isJoinGuildModalOpen).toBe(false);
  });
});
