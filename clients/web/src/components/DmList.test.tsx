import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useDmChannels } from "../lib/useDmChannels";
import { useChatUiStore } from "../store/chatUiStore";
import DmList from "./DmList";

vi.mock("../lib/useDmChannels", () => ({
  useDmChannels: vi.fn(),
}));

function mockDmChannels(
  overrides: Partial<ReturnType<typeof useDmChannels>> = {},
) {
  vi.mocked(useDmChannels).mockReturnValue({
    data: undefined,
    isPending: false,
    isError: false,
    ...overrides,
  } as never);
}

function renderDmList() {
  return render(
    <MemoryRouter>
      <DmList />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  useChatUiStore.setState({ selectedGuildId: "dm", selectedChannelId: null });
});

describe("DmList", () => {
  it("shows a loading state", () => {
    mockDmChannels({ isPending: true });

    renderDmList();

    expect(screen.getByText("Loading…")).toBeInTheDocument();
  });

  it("shows an error state", () => {
    mockDmChannels({ isError: true });

    renderDmList();

    expect(
      screen.getByText("Failed to load conversations."),
    ).toBeInTheDocument();
  });

  it("renders each conversation's other-user username and highlights the selected one", () => {
    useChatUiStore.setState({ selectedChannelId: "dm-2" });
    mockDmChannels({
      data: [
        {
          id: "dm-1",
          other_user: {
            id: "user-2",
            username: "alice",
            email: "a@example.com",
          },
          created_at: "t",
        },
        {
          id: "dm-2",
          other_user: { id: "user-3", username: "bob", email: "b@example.com" },
          created_at: "t",
        },
      ],
    });

    renderDmList();

    expect(screen.getByText("alice")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /bob/ })).toHaveAttribute(
      "aria-current",
      "true",
    );
  });

  it("opens the new-DM modal when the + button is clicked", async () => {
    mockDmChannels({ data: [] });
    const user = userEvent.setup();

    renderDmList();
    await user.click(
      screen.getByRole("button", { name: "New direct message" }),
    );

    expect(useChatUiStore.getState().isStartDmModalOpen).toBe(true);
  });
});
