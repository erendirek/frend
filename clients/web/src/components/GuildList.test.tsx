import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "../lib/apiClient";
import { useAuthStore } from "../store/authStore";
import { useChatUiStore } from "../store/chatUiStore";
import GuildList from "./GuildList";

vi.mock("../lib/apiClient", () => ({
  apiClient: { GET: vi.fn() },
}));

function renderGuildList() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <GuildList />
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
  });
});

describe("GuildList", () => {
  it("renders the fetched guilds and highlights the selected one", async () => {
    vi.mocked(apiClient.GET).mockResolvedValue({
      data: [
        { id: "guild-1", name: "Guild One", owner_id: "u1", created_at: "t", updated_at: "t" },
        { id: "guild-2", name: "Guild Two", owner_id: "u1", created_at: "t", updated_at: "t" },
      ],
      error: undefined,
      response: new Response(),
    } as never);
    useChatUiStore.setState({ selectedGuildId: "guild-2" });

    renderGuildList();

    await waitFor(() => expect(screen.getByText("Guild One")).toBeInTheDocument());
    expect(screen.getByText("Guild Two")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Guild Two" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("link", { name: "Guild One" })).not.toHaveAttribute("aria-current");
  });

  it("shows an error message when the guild list fails to load", async () => {
    vi.mocked(apiClient.GET).mockResolvedValue({
      data: undefined,
      error: { error: "boom" },
      response: new Response(),
    } as never);

    renderGuildList();

    expect(await screen.findByText("Failed to load guilds.")).toBeInTheDocument();
  });

  it("opens the create-guild modal when the + button is clicked", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.GET).mockResolvedValue({
      data: [],
      error: undefined,
      response: new Response(),
    } as never);

    renderGuildList();

    await user.click(screen.getByRole("button", { name: "Create guild" }));

    expect(useChatUiStore.getState().isCreateGuildModalOpen).toBe(true);
  });

  it("opens the join-guild modal when the join button is clicked", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.GET).mockResolvedValue({
      data: [],
      error: undefined,
      response: new Response(),
    } as never);

    renderGuildList();

    await user.click(screen.getByRole("button", { name: "Join a server" }));

    expect(useChatUiStore.getState().isJoinGuildModalOpen).toBe(true);
  });

  it("shows a settings affordance only for the selected guild", async () => {
    vi.mocked(apiClient.GET).mockResolvedValue({
      data: [
        { id: "guild-1", name: "Guild One", owner_id: "u1", created_at: "t", updated_at: "t" },
        { id: "guild-2", name: "Guild Two", owner_id: "u1", created_at: "t", updated_at: "t" },
      ],
      error: undefined,
      response: new Response(),
    } as never);
    useChatUiStore.setState({ selectedGuildId: "guild-2" });

    renderGuildList();

    await waitFor(() => expect(screen.getByText("Guild One")).toBeInTheDocument());
    expect(screen.getAllByRole("button", { name: "Guild settings" })).toHaveLength(1);
  });

  it("opens the guild-settings modal when the settings button is clicked", async () => {
    vi.mocked(apiClient.GET).mockResolvedValue({
      data: [{ id: "guild-1", name: "Guild One", owner_id: "u1", created_at: "t", updated_at: "t" }],
      error: undefined,
      response: new Response(),
    } as never);
    useChatUiStore.setState({ selectedGuildId: "guild-1" });
    const user = userEvent.setup();

    renderGuildList();

    await user.click(await screen.findByRole("button", { name: "Guild settings" }));

    expect(useChatUiStore.getState().isGuildSettingsModalOpen).toBe(true);
  });
});
