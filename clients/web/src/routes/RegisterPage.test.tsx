import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "../lib/apiClient";
import { useAuthStore } from "../store/authStore";
import RegisterPage from "./RegisterPage";

vi.mock("../lib/apiClient", () => ({
  apiClient: { POST: vi.fn() },
}));

const mockNavigate = vi.fn();
vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return { ...actual, useNavigate: () => mockNavigate };
});

function renderRegisterPage() {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  useAuthStore.setState({ accessToken: null, refreshToken: null });
});

describe("RegisterPage", () => {
  it("registers and stores tokens on success", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.POST).mockResolvedValue({
      data: { access_token: "access-1", refresh_token: "refresh-1", expires_in: 900 },
      error: undefined,
      response: new Response(),
    } as never);

    renderRegisterPage();

    await user.type(screen.getByLabelText("Username"), "alice");
    await user.type(screen.getByLabelText("Email"), "alice@example.com");
    await user.type(screen.getByLabelText("Password"), "hunter22properpassword");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() => expect(useAuthStore.getState().accessToken).toBe("access-1"));
    expect(apiClient.POST).toHaveBeenCalledWith("/auth/register", {
      body: {
        username: "alice",
        email: "alice@example.com",
        password: "hunter22properpassword",
      },
    });
    expect(mockNavigate).toHaveBeenCalledWith("/app");
  });

  it("shows an error message when registration fails", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.POST).mockResolvedValue({
      data: undefined,
      error: { error: "a user with that username or email already exists" },
      response: new Response(),
    } as never);

    renderRegisterPage();

    await user.type(screen.getByLabelText("Username"), "alice");
    await user.type(screen.getByLabelText("Email"), "alice@example.com");
    await user.type(screen.getByLabelText("Password"), "hunter22properpassword");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Registration failed — username/email may already be taken",
    );
    expect(useAuthStore.getState().accessToken).toBeNull();
  });
});
