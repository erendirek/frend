import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "../lib/apiClient";
import { useChatUiStore } from "../store/chatUiStore";
import Sidebar from "./Sidebar";

vi.mock("../lib/apiClient", () => ({
  apiClient: { GET: vi.fn() },
}));

function renderSidebar() {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <Sidebar />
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
  useChatUiStore.setState({ isSidebarOverlayOpen: false });
});

describe("Sidebar", () => {
  it("renders the guild list and channel list sections", () => {
    renderSidebar();

    expect(screen.getByRole("heading", { name: "Guilds" })).toBeInTheDocument();
    expect(
      screen.getByText("Select a guild to see its channels."),
    ).toBeInTheDocument();
  });

  it("shows no backdrop when the sidebar overlay is closed", () => {
    renderSidebar();

    expect(
      screen.queryByTestId("sidebar-overlay-backdrop"),
    ).not.toBeInTheDocument();
  });

  it("shows a backdrop that closes the overlay on click when it's open", async () => {
    useChatUiStore.setState({ isSidebarOverlayOpen: true });
    const user = userEvent.setup();
    renderSidebar();

    await user.click(screen.getByTestId("sidebar-overlay-backdrop"));

    expect(useChatUiStore.getState().isSidebarOverlayOpen).toBe(false);
  });

  it("renders the DM list instead of the channel list when direct messages is selected", () => {
    useChatUiStore.setState({ selectedGuildId: "dm" });

    renderSidebar();

    expect(
      screen.getByRole("heading", { name: "Direct Messages" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Select a guild to see its channels."),
    ).not.toBeInTheDocument();
  });

  it("renders the DM list instead of the channel list when friends is selected", () => {
    useChatUiStore.setState({ selectedGuildId: "friends" });

    renderSidebar();

    expect(
      screen.getByRole("heading", { name: "Direct Messages" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Select a guild to see its channels."),
    ).not.toBeInTheDocument();
  });
});
