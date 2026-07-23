import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "../lib/toast";
import { useChannels } from "../lib/useChannels";
import { useDeleteChannel } from "../lib/useDeleteChannel";
import { useGuilds } from "../lib/useGuilds";
import { useMe } from "../lib/useMe";
import { useUpdateChannel } from "../lib/useUpdateChannel";
import { useChatUiStore } from "../store/chatUiStore";
import ChannelSettingsModal from "./ChannelSettingsModal";

vi.mock("../lib/useMe", () => ({ useMe: vi.fn() }));
vi.mock("../lib/useGuilds", () => ({ useGuilds: vi.fn() }));
vi.mock("../lib/useChannels", () => ({ useChannels: vi.fn() }));
vi.mock("../lib/useUpdateChannel", () => ({ useUpdateChannel: vi.fn() }));
vi.mock("../lib/useDeleteChannel", () => ({ useDeleteChannel: vi.fn() }));
vi.mock("../lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const guild = {
  id: "guild-1",
  name: "My Guild",
  owner_id: "user-1",
  created_at: "t",
  updated_at: "t",
};
const channel = { id: "channel-1", guild_id: "guild-1", name: "general", created_at: "t" };

function mockMutation(hook: typeof useUpdateChannel | typeof useDeleteChannel) {
  const mutate = vi.fn((_arg?: unknown, opts?: { onSuccess?: () => void }) => opts?.onSuccess?.());
  vi.mocked(hook).mockReturnValue({ mutate, isPending: false, isError: false } as never);
  return mutate;
}

beforeEach(() => {
  vi.clearAllMocks();
  useChatUiStore.setState({
    selectedGuildId: "guild-1",
    selectedChannelId: "channel-1",
    drafts: {},
    isCreateGuildModalOpen: false,
    isCreateChannelModalOpen: false,
    isJoinGuildModalOpen: false,
    isGuildSettingsModalOpen: false,
    isChannelSettingsModalOpen: true,
    isSidebarOverlayOpen: false,
  });
  vi.mocked(useGuilds).mockReturnValue({ data: [guild] } as never);
  vi.mocked(useChannels).mockReturnValue({ data: [channel] } as never);
  mockMutation(useUpdateChannel);
  mockMutation(useDeleteChannel);
});

describe("ChannelSettingsModal", () => {
  it("renders nothing when closed", () => {
    useChatUiStore.setState({ isChannelSettingsModalOpen: false });
    vi.mocked(useMe).mockReturnValue({ data: { id: "user-1" } } as never);

    const { container } = render(<ChannelSettingsModal />);

    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing for a non-owner", () => {
    vi.mocked(useMe).mockReturnValue({ data: { id: "user-2" } } as never);

    const { container } = render(<ChannelSettingsModal />);

    expect(container).toBeEmptyDOMElement();
  });

  it("shows rename and delete controls for the owner", () => {
    vi.mocked(useMe).mockReturnValue({ data: { id: "user-1" } } as never);

    render(<ChannelSettingsModal />);

    expect(screen.getByRole("dialog", { name: "Channel settings" })).toBeInTheDocument();
    expect(screen.getByDisplayValue("general")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Rename" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete channel" })).toBeInTheDocument();
  });

  it("renames the channel with the edited name", async () => {
    vi.mocked(useMe).mockReturnValue({ data: { id: "user-1" } } as never);
    const mutate = mockMutation(useUpdateChannel);
    const user = userEvent.setup();

    render(<ChannelSettingsModal />);
    const input = screen.getByDisplayValue("general");
    await user.clear(input);
    await user.type(input, "renamed");
    await user.click(screen.getByRole("button", { name: "Rename" }));

    expect(mutate).toHaveBeenCalledWith("renamed", expect.anything());
    expect(toast.success).toHaveBeenCalledWith("Channel renamed");
  });

  it("deletes the channel after confirming", async () => {
    vi.mocked(useMe).mockReturnValue({ data: { id: "user-1" } } as never);
    const mutate = mockMutation(useDeleteChannel);
    const user = userEvent.setup();

    render(<ChannelSettingsModal />);
    await user.click(screen.getByRole("button", { name: "Delete channel" }));
    await user.click(screen.getByRole("button", { name: "Delete channel" }));

    expect(mutate).toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith("Channel deleted");
  });
});
