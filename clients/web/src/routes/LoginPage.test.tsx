import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "../lib/apiClient";
import { useAuthStore } from "../store/authStore";
import LoginPage from "./LoginPage";

vi.mock("../lib/apiClient", () => ({
  apiClient: { POST: vi.fn() },
}));

const mockNavigate = vi.fn();
vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return { ...actual, useNavigate: () => mockNavigate };
});

function renderLoginPage() {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  useAuthStore.setState({ accessToken: null, refreshToken: null });
});

describe("LoginPage", () => {
  it("logs in and stores tokens on success", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.POST).mockResolvedValue({
      data: { access_token: "access-1", refresh_token: "refresh-1", expires_in: 900 },
      error: undefined,
      response: new Response(),
    } as never);

    renderLoginPage();

    await user.type(screen.getByLabelText("Email"), "alice@example.com");
    await user.type(screen.getByLabelText("Password"), "hunter22properpassword");
    await user.click(screen.getByRole("button", { name: "Log in" }));

    await waitFor(() => expect(useAuthStore.getState().accessToken).toBe("access-1"));
    expect(apiClient.POST).toHaveBeenCalledWith("/auth/login", {
      body: { email: "alice@example.com", password: "hunter22properpassword" },
    });
    expect(mockNavigate).toHaveBeenCalledWith("/app");
  });

  it("shows an error message on invalid credentials", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.POST).mockResolvedValue({
      data: undefined,
      error: { error: "invalid credentials" },
      response: new Response(),
    } as never);

    renderLoginPage();

    await user.type(screen.getByLabelText("Email"), "alice@example.com");
    await user.type(screen.getByLabelText("Password"), "wrong-password");
    await user.click(screen.getByRole("button", { name: "Log in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password");
    expect(useAuthStore.getState().accessToken).toBeNull();
  });
});
