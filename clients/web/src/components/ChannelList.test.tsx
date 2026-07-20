import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "../lib/apiClient";
import { useChatUiStore } from "../store/chatUiStore";
import ChannelList from "./ChannelList";

vi.mock("../lib/apiClient", () => ({
  apiClient: { GET: vi.fn() },
}));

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
  useChatUiStore.setState({
    selectedGuildId: null,
    selectedChannelId: null,
    drafts: {},
    isCreateGuildModalOpen: false,
    isCreateChannelModalOpen: false,
  });
});

describe("ChannelList", () => {
  it("prompts to select a guild when none is selected", () => {
    renderChannelList();

    expect(screen.getByText("Select a guild to see its channels.")).toBeInTheDocument();
  });

  it("renders channels for the selected guild and highlights the selected one", async () => {
    useChatUiStore.setState({ selectedGuildId: "guild-1", selectedChannelId: "channel-2" });
    vi.mocked(apiClient.GET).mockResolvedValue({
      data: [
        { id: "channel-1", guild_id: "guild-1", name: "general", created_at: "t" },
        { id: "channel-2", guild_id: "guild-1", name: "random", created_at: "t" },
      ],
      error: undefined,
      response: new Response(),
    } as never);

    renderChannelList();

    await waitFor(() => expect(screen.getByText("# general")).toBeInTheDocument());
    expect(apiClient.GET).toHaveBeenCalledWith("/guilds/{guild_id}/channels", {
      params: { path: { guild_id: "guild-1" } },
    });
    expect(screen.getByRole("link", { name: "# random" })).toHaveAttribute("aria-current", "true");
  });

  it("opens the create-channel modal when the + button is clicked", async () => {
    useChatUiStore.setState({ selectedGuildId: "guild-1" });
    vi.mocked(apiClient.GET).mockResolvedValue({
      data: [],
      error: undefined,
      response: new Response(),
    } as never);
    const user = userEvent.setup();

    renderChannelList();

    await user.click(screen.getByRole("button", { name: "Create channel" }));

    expect(useChatUiStore.getState().isCreateChannelModalOpen).toBe(true);
  });
});
