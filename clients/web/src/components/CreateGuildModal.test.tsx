import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useCreateGuild } from "../lib/useCreateGuild";
import { useChatUiStore } from "../store/chatUiStore";
import CreateGuildModal from "./CreateGuildModal";

vi.mock("../lib/useCreateGuild", () => ({
  useCreateGuild: vi.fn(),
}));

function mockCreateGuild(overrides: Partial<ReturnType<typeof useCreateGuild>> = {}) {
  const mutate = vi.fn();
  vi.mocked(useCreateGuild).mockReturnValue({
    mutate,
    isPending: false,
    isError: false,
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
    isCreateGuildModalOpen: false,
    isCreateChannelModalOpen: false,
  });
});

describe("CreateGuildModal", () => {
  it("renders nothing when closed", () => {
    mockCreateGuild();
    const { container } = render(<CreateGuildModal />);

    expect(container).toBeEmptyDOMElement();
  });

  it("submits the entered name when open", async () => {
    const mutate = mockCreateGuild();
    useChatUiStore.getState().openModal("createGuild");
    const user = userEvent.setup();

    render(<CreateGuildModal />);
    expect(screen.getByRole("dialog", { name: "Create a guild" })).toBeInTheDocument();
    await user.type(screen.getByLabelText("Guild name"), "My Guild");
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(mutate).toHaveBeenCalledWith("My Guild", expect.anything());
  });

  it("closes the modal when Cancel is clicked", async () => {
    mockCreateGuild();
    useChatUiStore.getState().openModal("createGuild");
    const user = userEvent.setup();

    render(<CreateGuildModal />);
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(useChatUiStore.getState().isCreateGuildModalOpen).toBe(false);
  });
});
