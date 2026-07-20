import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "../lib/apiClient";
import Sidebar from "./Sidebar";

vi.mock("../lib/apiClient", () => ({
  apiClient: { GET: vi.fn() },
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(apiClient.GET).mockResolvedValue({
    data: [],
    error: undefined,
    response: new Response(),
  } as never);
});

describe("Sidebar", () => {
  it("renders the guild list and channel list sections", () => {
    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <Sidebar />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByRole("heading", { name: "Guilds" })).toBeInTheDocument();
    expect(screen.getByText("Select a guild to see its channels.")).toBeInTheDocument();
  });
});
