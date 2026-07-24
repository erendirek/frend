import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useCreateChannel } from "../lib/useCreateChannel";
import { useChatUiStore } from "../store/chatUiStore";
import CreateChannelModal from "./CreateChannelModal";

vi.mock("../lib/useCreateChannel", () => ({
  useCreateChannel: vi.fn(),
}));

function mockCreateChannel(
  overrides: Partial<ReturnType<typeof useCreateChannel>> = {},
) {
  const mutate = vi.fn();
  vi.mocked(useCreateChannel).mockReturnValue({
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

describe("CreateChannelModal", () => {
  it("renders nothing when closed", () => {
    mockCreateChannel();
    const { container } = render(<CreateChannelModal />);

    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing when open but no guild is selected", () => {
    mockCreateChannel();
    useChatUiStore.getState().openModal("createChannel");
    const { container } = render(<CreateChannelModal />);

    expect(container).toBeEmptyDOMElement();
  });

  it("submits the entered name for the selected guild, defaulting to a text channel", async () => {
    const mutate = mockCreateChannel();
    useChatUiStore.setState({
      selectedGuildId: "guild-1",
      isCreateChannelModalOpen: true,
    });
    const user = userEvent.setup();

    render(<CreateChannelModal />);
    expect(
      screen.getByRole("dialog", { name: "Create a channel" }),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText("Channel name"), "general");
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(useCreateChannel).toHaveBeenCalledWith("guild-1");
    expect(mutate).toHaveBeenCalledWith(
      { name: "general", kind: "guild" },
      expect.anything(),
    );
  });

  it("submits kind: voice when the Voice option is selected", async () => {
    const mutate = mockCreateChannel();
    useChatUiStore.setState({
      selectedGuildId: "guild-1",
      isCreateChannelModalOpen: true,
    });
    const user = userEvent.setup();

    render(<CreateChannelModal />);
    await user.type(screen.getByLabelText("Channel name"), "lounge");
    await user.click(screen.getByRole("radio", { name: "Voice" }));
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(mutate).toHaveBeenCalledWith(
      { name: "lounge", kind: "voice" },
      expect.anything(),
    );
  });
});
