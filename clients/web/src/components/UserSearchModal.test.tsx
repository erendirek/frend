import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useStartDm } from "../lib/useStartDm";
import { useUserSearch } from "../lib/useUserSearch";
import { useChatUiStore } from "../store/chatUiStore";
import UserSearchModal from "./UserSearchModal";

const navigateMock = vi.fn();

vi.mock("react-router-dom", async () => {
  const actual =
    await vi.importActual<typeof import("react-router-dom")>(
      "react-router-dom",
    );
  return { ...actual, useNavigate: () => navigateMock };
});
vi.mock("../lib/useUserSearch", () => ({
  useUserSearch: vi.fn(),
}));
vi.mock("../lib/useStartDm", () => ({
  useStartDm: vi.fn(),
}));

function mockUserSearch(
  overrides: Partial<ReturnType<typeof useUserSearch>> = {},
) {
  vi.mocked(useUserSearch).mockReturnValue({
    data: undefined,
    isFetching: false,
    isError: false,
    ...overrides,
  } as never);
}

function mockStartDm(overrides: Partial<ReturnType<typeof useStartDm>> = {}) {
  const mutate = vi.fn(
    (_arg?: unknown, opts?: { onSuccess?: (dm: { id: string }) => void }) =>
      opts?.onSuccess?.({ id: "dm-1" }),
  );
  vi.mocked(useStartDm).mockReturnValue({
    mutate,
    isPending: false,
    ...overrides,
  } as never);
  return mutate;
}

beforeEach(() => {
  vi.clearAllMocks();
  useChatUiStore.setState({
    selectedGuildId: null,
    selectedChannelId: null,
    drafts: {},
    isStartDmModalOpen: false,
  });
});

describe("UserSearchModal", () => {
  it("renders nothing when closed", () => {
    mockUserSearch();
    mockStartDm();
    const { container } = render(<UserSearchModal />);

    expect(container).toBeEmptyDOMElement();
  });

  it("shows search results and starts a DM on selection, then navigates to it", async () => {
    mockUserSearch({
      data: [{ id: "user-2", username: "bob", email: "b@example.com" }],
    });
    const mutate = mockStartDm();
    useChatUiStore.getState().openModal("startDm");
    const user = userEvent.setup();

    render(<UserSearchModal />);
    expect(
      screen.getByRole("dialog", { name: "New direct message" }),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText("Search users"), "bob");
    await user.click(screen.getByRole("button", { name: /bob/ }));

    expect(mutate).toHaveBeenCalledWith("user-2", expect.anything());
    expect(navigateMock).toHaveBeenCalledWith("/app/dm/dm-1");
    expect(useChatUiStore.getState().isStartDmModalOpen).toBe(false);
  });

  it("shows a no-results message for a query with no matches", async () => {
    mockUserSearch({ data: [] });
    mockStartDm();
    useChatUiStore.getState().openModal("startDm");
    const user = userEvent.setup();

    render(<UserSearchModal />);
    await user.type(screen.getByLabelText("Search users"), "nobody");

    expect(screen.getByText("No users found.")).toBeInTheDocument();
  });
});
