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
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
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
    isSidebarOverlayOpen: false,
  });
});

describe("GuildList", () => {
  it("renders the fetched guilds and highlights the selected one", async () => {
    vi.mocked(apiClient.GET).mockResolvedValue({
      data: [
        {
          id: "guild-1",
          name: "Guild One",
          owner_id: "u1",
          created_at: "t",
          updated_at: "t",
        },
        {
          id: "guild-2",
          name: "Guild Two",
          owner_id: "u1",
          created_at: "t",
          updated_at: "t",
        },
      ],
      error: undefined,
      response: new Response(),
    } as never);
    useChatUiStore.setState({ selectedGuildId: "guild-2" });

    renderGuildList();

    await waitFor(() =>
      expect(screen.getByText("Guild One")).toBeInTheDocument(),
    );
    expect(screen.getByText("Guild Two")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Guild Two" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(screen.getByRole("link", { name: "Guild One" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("shows an error message when the guild list fails to load", async () => {
    vi.mocked(apiClient.GET).mockResolvedValue({
      data: undefined,
      error: { error: "boom" },
      response: new Response(),
    } as never);

    renderGuildList();

    expect(
      await screen.findByText("Failed to load guilds."),
    ).toBeInTheDocument();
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

  it("highlights the direct-messages entry when it is selected", async () => {
    vi.mocked(apiClient.GET).mockResolvedValue({
      data: [],
      error: undefined,
      response: new Response(),
    } as never);
    useChatUiStore.setState({ selectedGuildId: "dm" });

    renderGuildList();

    expect(
      screen.getByRole("link", { name: "Direct messages" }),
    ).toHaveAttribute("aria-current", "true");
  });

  it("highlights the friends entry when it is selected", () => {
    vi.mocked(apiClient.GET).mockResolvedValue({
      data: [],
      error: undefined,
      response: new Response(),
    } as never);
    useChatUiStore.setState({ selectedGuildId: "friends" });

    renderGuildList();

    expect(screen.getByRole("link", { name: "Friends" })).toHaveAttribute(
      "aria-current",
      "true",
    );
  });

  it("shows a badge with the incoming pending-request count", async () => {
    vi.mocked(apiClient.GET).mockImplementation((path: string) => {
      if (path === "/friends/requests") {
        return Promise.resolve({
          data: [
            {
              user: { id: "u1", username: "a", email: "a@example.com" },
              status: "pending",
              requested_by_me: false,
              created_at: "t",
              updated_at: "t",
            },
            {
              user: { id: "u2", username: "b", email: "b@example.com" },
              status: "pending",
              requested_by_me: true,
              created_at: "t",
              updated_at: "t",
            },
          ],
          error: undefined,
          response: new Response(),
        }) as never;
      }
      return Promise.resolve({
        data: [],
        error: undefined,
        response: new Response(),
      }) as never;
    });

    renderGuildList();

    expect(
      await screen.findByTestId("pending-friend-requests-badge"),
    ).toHaveTextContent("1");
  });
});
