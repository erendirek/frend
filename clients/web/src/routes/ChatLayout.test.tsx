import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "../lib/apiClient";
import { useChatUiStore } from "../store/chatUiStore";
import ChatLayout from "./ChatLayout";

vi.mock("../lib/useGatewayConnection", () => ({
  useGatewayConnection: () => ({ status: "open" }),
}));

vi.mock("../lib/useVoiceConnection", () => ({
  useVoiceConnection: () => ({
    join: vi.fn(),
    leave: vi.fn(),
    toggleMute: vi.fn(),
  }),
}));

vi.mock("../lib/apiClient", () => ({
  apiClient: { GET: vi.fn() },
}));

function renderAt(path: string) {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/app/:guildId?/:channelId?" element={<ChatLayout />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(apiClient.GET).mockResolvedValue({
    data: [],
    error: undefined,
    response: new Response(),
  } as never);
  useChatUiStore.setState({
    selectedGuildId: null,
    selectedChannelId: null,
    drafts: {},
    isCreateGuildModalOpen: false,
    isCreateChannelModalOpen: false,
    isSidebarOverlayOpen: false,
  });
});

describe("ChatLayout", () => {
  it("mirrors the guild and channel route params into chatUiStore", async () => {
    renderAt("/app/guild-1/channel-1");

    await waitFor(() => {
      expect(useChatUiStore.getState().selectedGuildId).toBe("guild-1");
      expect(useChatUiStore.getState().selectedChannelId).toBe("channel-1");
    });
    expect(await screen.findByLabelText("Message")).toBeInTheDocument();
  });

  it("selects nothing when no params are present", async () => {
    renderAt("/app");

    await waitFor(() =>
      expect(useChatUiStore.getState().selectedGuildId).toBeNull(),
    );
    expect(useChatUiStore.getState().selectedChannelId).toBeNull();
    expect(screen.getByText("Select a channel")).toBeInTheDocument();
  });

  it("shows the gateway status", () => {
    renderAt("/app");

    expect(screen.getByText("Connected")).toBeInTheDocument();
  });

  it("toggles the sidebar overlay when the menu button is clicked", async () => {
    const user = userEvent.setup();
    renderAt("/app");

    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
    expect(useChatUiStore.getState().isSidebarOverlayOpen).toBe(true);

    await user.click(screen.getByRole("button", { name: "Toggle sidebar" }));
    expect(useChatUiStore.getState().isSidebarOverlayOpen).toBe(false);
  });

  it("does not render the member list panel for the DM sentinel guildId", async () => {
    renderAt("/app/dm/dm-channel-1");

    await waitFor(() => {
      expect(useChatUiStore.getState().selectedGuildId).toBe("dm");
      expect(useChatUiStore.getState().selectedChannelId).toBe("dm-channel-1");
    });
    expect(
      screen.queryByRole("heading", { name: "Members" }),
    ).not.toBeInTheDocument();
  });

  it("renders the friends panel instead of the message area for the friends sentinel guildId", async () => {
    renderAt("/app/friends");

    await waitFor(() =>
      expect(useChatUiStore.getState().selectedGuildId).toBe("friends"),
    );
    expect(
      await screen.findByRole("heading", { name: "Friends", level: 1 }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Select a channel")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Members" }),
    ).not.toBeInTheDocument();
  });
});
