import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "../lib/apiClient";
import { useAuthStore } from "../store/authStore";
import { useChatUiStore } from "../store/chatUiStore";
import ChannelList from "./ChannelList";

vi.mock("../lib/apiClient", () => ({
  apiClient: { GET: vi.fn() },
}));

const guild = { id: "guild-1", name: "Guild One", owner_id: "user-1", created_at: "t", updated_at: "t" };
const channels = [
  { id: "channel-1", guild_id: "guild-1", name: "general", created_at: "t" },
  { id: "channel-2", guild_id: "guild-1", name: "random", created_at: "t" },
];

// Every /me, /guilds, and /guilds/:id/channels call shares this one mocked
// GET, so route each by the path it was called with.
function mockRoutedGet(overrides: { me?: unknown; guilds?: unknown; channels?: unknown } = {}) {
  vi.mocked(apiClient.GET).mockImplementation(((path: string) => {
    const data =
      path === "/me"
        ? overrides.me ?? { id: "user-1", username: "alice", email: "a@example.com" }
        : path === "/guilds"
          ? overrides.guilds ?? [guild]
          : (overrides.channels ?? channels);
    return Promise.resolve({ data, error: undefined, response: new Response() });
  }) as never);
}

function renderChannelList() {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <ChannelList />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({ accessToken: "token-1", refreshToken: "refresh-1" });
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

describe("ChannelList", () => {
  it("prompts to select a guild when none is selected", () => {
    renderChannelList();

    expect(screen.getByText("Select a guild to see its channels.")).toBeInTheDocument();
  });

  it("renders channels for the selected guild and highlights the selected one", async () => {
    useChatUiStore.setState({ selectedGuildId: "guild-1", selectedChannelId: "channel-2" });
    mockRoutedGet();

    renderChannelList();

    await waitFor(() => expect(screen.getByText("# general")).toBeInTheDocument());
    expect(apiClient.GET).toHaveBeenCalledWith("/guilds/{guild_id}/channels", {
      params: { path: { guild_id: "guild-1" } },
    });
    expect(screen.getByRole("link", { name: "# random" })).toHaveAttribute("aria-current", "true");
  });

  it("opens the create-channel modal when the + button is clicked", async () => {
    useChatUiStore.setState({ selectedGuildId: "guild-1" });
    mockRoutedGet({ channels: [] });
    const user = userEvent.setup();

    renderChannelList();

    await user.click(screen.getByRole("button", { name: "Create channel" }));

    expect(useChatUiStore.getState().isCreateChannelModalOpen).toBe(true);
  });

  it("shows a channel-settings affordance only for the selected channel, for the owner", async () => {
    useChatUiStore.setState({ selectedGuildId: "guild-1", selectedChannelId: "channel-2" });
    mockRoutedGet();

    renderChannelList();

    await waitFor(() => expect(screen.getByText("# general")).toBeInTheDocument());
    expect(screen.getAllByRole("button", { name: "Channel settings" })).toHaveLength(1);
  });

  it("hides the channel-settings affordance for a non-owner", async () => {
    useChatUiStore.setState({ selectedGuildId: "guild-1", selectedChannelId: "channel-2" });
    mockRoutedGet({ me: { id: "user-2", username: "bob", email: "b@example.com" } });

    renderChannelList();

    await waitFor(() => expect(screen.getByText("# general")).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "Channel settings" })).not.toBeInTheDocument();
  });

  it("opens the channel-settings modal when the settings button is clicked", async () => {
    useChatUiStore.setState({ selectedGuildId: "guild-1", selectedChannelId: "channel-2" });
    mockRoutedGet();
    const user = userEvent.setup();

    renderChannelList();

    await user.click(await screen.findByRole("button", { name: "Channel settings" }));

    expect(useChatUiStore.getState().isChannelSettingsModalOpen).toBe(true);
  });

  it("shows the selected guild's name in the header", async () => {
    useChatUiStore.setState({ selectedGuildId: "guild-1" });
    mockRoutedGet();

    renderChannelList();

    expect(await screen.findByText("Guild One")).toBeInTheDocument();
  });

  it("shows a guild-settings affordance for the selected guild", async () => {
    useChatUiStore.setState({ selectedGuildId: "guild-1" });
    mockRoutedGet();

    renderChannelList();

    expect(await screen.findByRole("button", { name: "Guild settings" })).toBeInTheDocument();
  });

  it("opens the guild-settings modal when the guild-settings button is clicked", async () => {
    useChatUiStore.setState({ selectedGuildId: "guild-1" });
    mockRoutedGet();
    const user = userEvent.setup();

    renderChannelList();

    await user.click(await screen.findByRole("button", { name: "Guild settings" }));

    expect(useChatUiStore.getState().isGuildSettingsModalOpen).toBe(true);
  });
});
