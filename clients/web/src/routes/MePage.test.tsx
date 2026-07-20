import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "../lib/apiClient";
import { useAuthStore } from "../store/authStore";
import MePage from "./MePage";

vi.mock("../lib/apiClient", () => ({
  apiClient: { GET: vi.fn(), POST: vi.fn() },
}));

const mockNavigate = vi.fn();
vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return { ...actual, useNavigate: () => mockNavigate };
});

function renderMePage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <MePage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({ accessToken: "access-1", refreshToken: "refresh-1" });
  vi.mocked(apiClient.GET).mockResolvedValue({
    data: { id: "user-1", username: "alice", email: "alice@example.com" },
    error: undefined,
    response: new Response(),
  } as never);
});

describe("MePage", () => {
  it("shows the profile and a link to the chat UI", async () => {
    renderMePage();

    expect(await screen.findByText("Welcome, alice")).toBeInTheDocument();
    expect(screen.getByText("alice@example.com")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to chat" })).toHaveAttribute("href", "/app");
  });

  it("logs out and navigates to /login", async () => {
    vi.mocked(apiClient.POST).mockResolvedValue({
      data: undefined,
      error: undefined,
      response: new Response(),
    } as never);
    const user = userEvent.setup();
    renderMePage();

    await screen.findByText("Welcome, alice");
    await user.click(screen.getByRole("button", { name: "Log out" }));

    await waitFor(() => expect(useAuthStore.getState().accessToken).toBeNull());
    expect(apiClient.POST).toHaveBeenCalledWith("/auth/logout", {
      body: { refresh_token: "refresh-1" },
    });
    expect(mockNavigate).toHaveBeenCalledWith("/login");
  });

  it("shows an error when the profile fails to load", async () => {
    vi.mocked(apiClient.GET).mockResolvedValue({
      data: undefined,
      error: { error: "boom" },
      response: new Response(),
    } as never);

    renderMePage();

    expect(await screen.findByRole("alert")).toHaveTextContent("Failed to load your profile.");
  });
});
