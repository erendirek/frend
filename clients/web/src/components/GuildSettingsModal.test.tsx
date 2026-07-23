import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "../lib/toast";
import { useDeleteGuild } from "../lib/useDeleteGuild";
import { useGuilds } from "../lib/useGuilds";
import { useLeaveGuild } from "../lib/useLeaveGuild";
import { useMe } from "../lib/useMe";
import { useUpdateGuild } from "../lib/useUpdateGuild";
import { useChatUiStore } from "../store/chatUiStore";
import GuildSettingsModal from "./GuildSettingsModal";

vi.mock("../lib/useMe", () => ({ useMe: vi.fn() }));
vi.mock("../lib/useGuilds", () => ({ useGuilds: vi.fn() }));
vi.mock("../lib/useUpdateGuild", () => ({ useUpdateGuild: vi.fn() }));
vi.mock("../lib/useDeleteGuild", () => ({ useDeleteGuild: vi.fn() }));
vi.mock("../lib/useLeaveGuild", () => ({ useLeaveGuild: vi.fn() }));
vi.mock("../lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const mockNavigate = vi.fn();
vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return { ...actual, useNavigate: () => mockNavigate };
});

const guild = {
  id: "guild-1",
  name: "My Guild",
  owner_id: "user-1",
  created_at: "t",
  updated_at: "t",
};

function mockMutation(hook: typeof useUpdateGuild | typeof useDeleteGuild | typeof useLeaveGuild) {
  const mutate = vi.fn((_arg?: unknown, opts?: { onSuccess?: () => void }) => opts?.onSuccess?.());
  vi.mocked(hook).mockReturnValue({ mutate, isPending: false, isError: false } as never);
  return mutate;
}

beforeEach(() => {
  vi.clearAllMocks();
  useChatUiStore.setState({
    selectedGuildId: "guild-1",
    selectedChannelId: null,
    drafts: {},
    isCreateGuildModalOpen: false,
    isCreateChannelModalOpen: false,
    isJoinGuildModalOpen: false,
    isGuildSettingsModalOpen: true,
    isChannelSettingsModalOpen: false,
    isSidebarOverlayOpen: false,
  });
  vi.mocked(useGuilds).mockReturnValue({ data: [guild] } as never);
  mockMutation(useUpdateGuild);
  mockMutation(useDeleteGuild);
  mockMutation(useLeaveGuild);
});

describe("GuildSettingsModal", () => {
  it("renders nothing when closed", () => {
    useChatUiStore.setState({ isGuildSettingsModalOpen: false });
    vi.mocked(useMe).mockReturnValue({ data: { id: "user-1" } } as never);

    const { container } = render(<GuildSettingsModal />);

    expect(container).toBeEmptyDOMElement();
  });

  it("shows rename and delete controls for the owner", () => {
    vi.mocked(useMe).mockReturnValue({ data: { id: "user-1" } } as never);

    render(<GuildSettingsModal />);

    expect(screen.getByRole("dialog", { name: "Guild settings" })).toBeInTheDocument();
    expect(screen.getByDisplayValue("My Guild")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Rename" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete guild" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Leave guild" })).not.toBeInTheDocument();
  });

  it("renames the guild with the edited name", async () => {
    vi.mocked(useMe).mockReturnValue({ data: { id: "user-1" } } as never);
    const mutate = mockMutation(useUpdateGuild);
    const user = userEvent.setup();

    render(<GuildSettingsModal />);
    const input = screen.getByDisplayValue("My Guild");
    await user.clear(input);
    await user.type(input, "Renamed");
    await user.click(screen.getByRole("button", { name: "Rename" }));

    expect(mutate).toHaveBeenCalledWith("Renamed", expect.anything());
    expect(toast.success).toHaveBeenCalledWith("Guild renamed");
  });

  it("deletes the guild after confirming, then navigates away", async () => {
    vi.mocked(useMe).mockReturnValue({ data: { id: "user-1" } } as never);
    const mutate = mockMutation(useDeleteGuild);
    const user = userEvent.setup();

    render(<GuildSettingsModal />);
    await user.click(screen.getByRole("button", { name: "Delete guild" }));
    await user.click(screen.getByRole("button", { name: "Delete guild" }));

    expect(mutate).toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith("Guild deleted");
    expect(mockNavigate).toHaveBeenCalledWith("/app");
  });

  it("shows only a leave option for a non-owner member", () => {
    vi.mocked(useMe).mockReturnValue({ data: { id: "user-2" } } as never);

    render(<GuildSettingsModal />);

    expect(screen.queryByRole("button", { name: "Rename" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete guild" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Leave guild" })).toBeInTheDocument();
  });

  it("leaves the guild and navigates away", async () => {
    vi.mocked(useMe).mockReturnValue({ data: { id: "user-2" } } as never);
    const mutate = mockMutation(useLeaveGuild);
    const user = userEvent.setup();

    render(<GuildSettingsModal />);
    await user.click(screen.getByRole("button", { name: "Leave guild" }));

    expect(mutate).toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith("Left guild");
    expect(mockNavigate).toHaveBeenCalledWith("/app");
  });

  it("shows the guild id to a non-owner member too", () => {
    vi.mocked(useMe).mockReturnValue({ data: { id: "user-2" } } as never);

    render(<GuildSettingsModal />);

    expect(screen.getByText("guild-1")).toBeInTheDocument();
  });

  it("copies the guild id and shows a success toast when the copy button is clicked", async () => {
    vi.mocked(useMe).mockReturnValue({ data: { id: "user-1" } } as never);
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });

    render(<GuildSettingsModal />);
    await user.click(screen.getByRole("button", { name: "Copy guild ID" }));

    expect(writeText).toHaveBeenCalledWith("guild-1");
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Guild ID copied"));
  });

  it("shows an error toast when the clipboard write fails", async () => {
    vi.mocked(useMe).mockReturnValue({ data: { id: "user-1" } } as never);
    const user = userEvent.setup();
    const writeText = vi.fn().mockRejectedValue(new Error("permission denied"));
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });

    render(<GuildSettingsModal />);
    await user.click(screen.getByRole("button", { name: "Copy guild ID" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Failed to copy guild ID"));
    expect(toast.success).not.toHaveBeenCalled();
  });
});
