import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useSendMessage } from "../lib/useSendMessage";
import { useChatUiStore } from "../store/chatUiStore";
import Composer from "./Composer";

vi.mock("../lib/useSendMessage", () => ({
  useSendMessage: vi.fn(),
}));

function mockSendMessage(overrides: Partial<ReturnType<typeof useSendMessage>> = {}) {
  const mutate = vi.fn();
  vi.mocked(useSendMessage).mockReturnValue({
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

describe("Composer", () => {
  it("updates the per-channel draft as the user types", async () => {
    mockSendMessage();
    const user = userEvent.setup();
    render(<Composer channelId="channel-1" />);

    await user.type(screen.getByLabelText("Message"), "hello");

    expect(useChatUiStore.getState().drafts["channel-1"]).toBe("hello");
  });

  it("submits the trimmed draft and clears it", async () => {
    const mutate = mockSendMessage();
    useChatUiStore.getState().setDraft("channel-1", "  hello  ");
    const user = userEvent.setup();
    render(<Composer channelId="channel-1" />);

    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(mutate).toHaveBeenCalledWith("hello");
    expect(useChatUiStore.getState().drafts["channel-1"]).toBeUndefined();
  });

  it("submits on Enter but inserts a newline on Shift+Enter", async () => {
    const mutate = mockSendMessage();
    const user = userEvent.setup();
    render(<Composer channelId="channel-1" />);
    const textarea = screen.getByLabelText("Message");

    await user.type(textarea, "line one{Shift>}{Enter}{/Shift}line two");
    expect(mutate).not.toHaveBeenCalled();
    expect(useChatUiStore.getState().drafts["channel-1"]).toBe("line one\nline two");

    await user.type(textarea, "{Enter}");
    expect(mutate).toHaveBeenCalledWith("line one\nline two");
  });

  it("disables the send button when the draft is empty", () => {
    mockSendMessage();
    render(<Composer channelId="channel-1" />);

    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  });

  it("shows an error message when sending failed", () => {
    mockSendMessage({ isError: true });
    render(<Composer channelId="channel-1" />);

    expect(screen.getByRole("alert")).toHaveTextContent("Failed to send");
  });
});
