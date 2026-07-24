import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useGuildMembers } from "../lib/useGuildMembers";
import { useJoinVoice } from "../lib/useJoinVoice";
import { useVoiceStore } from "../store/voiceStore";
import VoiceChannelPanel from "./VoiceChannelPanel";

vi.mock("../lib/useGuildMembers", () => ({
  useGuildMembers: vi.fn(),
}));
vi.mock("../lib/useJoinVoice", () => ({
  useJoinVoice: vi.fn(),
}));

function mockMembers(
  overrides: Partial<ReturnType<typeof useGuildMembers>> = {},
) {
  vi.mocked(useGuildMembers).mockReturnValue({
    data: [
      { user_id: "user-1", username: "alice", role: "owner", joined_at: "t" },
      { user_id: "user-2", username: "bob", role: "member", joined_at: "t" },
    ],
    isPending: false,
    isError: false,
    ...overrides,
  } as never);
}

function mockJoinVoice(
  overrides: Partial<ReturnType<typeof useJoinVoice>> = {},
) {
  const mutate = vi.fn();
  vi.mocked(useJoinVoice).mockReturnValue({
    mutate,
    isPending: false,
    isError: false,
    ...overrides,
  } as never);
  return mutate;
}

function renderPanel({
  queryClient = new QueryClient(),
  join = vi.fn(),
  leave = vi.fn(),
  toggleMute = vi.fn(),
}: {
  queryClient?: QueryClient;
  join?: (channelId: string, details: unknown) => Promise<void>;
  leave?: () => void;
  toggleMute?: () => void;
} = {}) {
  return render(
    <QueryClientProvider client={queryClient}>
      <VoiceChannelPanel
        guildId="guild-1"
        channelId="channel-1"
        join={join as never}
        leave={leave}
        toggleMute={toggleMute}
      />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  useVoiceStore.setState({
    channelId: null,
    status: "idle",
    isMuted: false,
    error: null,
  });
});

describe("VoiceChannelPanel", () => {
  it("shows a Join Voice button when not connected here", () => {
    mockMembers();
    mockJoinVoice();

    renderPanel();

    expect(
      screen.getByRole("button", { name: "Join Voice" }),
    ).toBeInTheDocument();
  });

  it("requests a token then hands it to join() on success", async () => {
    mockMembers();
    let onSuccess: ((data: unknown) => void) | undefined;
    const mutate = vi.fn((_input, options) => {
      onSuccess = options?.onSuccess;
    });
    vi.mocked(useJoinVoice).mockReturnValue({
      mutate,
      isPending: false,
      isError: false,
    } as never);
    const join = vi.fn();
    const user = userEvent.setup();

    renderPanel({ join });
    await user.click(screen.getByRole("button", { name: "Join Voice" }));
    onSuccess?.({
      voice_token: "vt-1",
      media_url: "ws://localhost:7880/voice",
      ice_servers: ["stun:stun.l.google.com:19302"],
    });

    expect(join).toHaveBeenCalledWith("channel-1", {
      voiceToken: "vt-1",
      mediaUrl: "ws://localhost:7880/voice",
      iceServers: ["stun:stun.l.google.com:19302"],
    });
  });

  it("shows Connecting… and disables the button while connecting here", () => {
    mockMembers();
    mockJoinVoice();
    useVoiceStore.setState({ channelId: "channel-1", status: "connecting" });

    renderPanel();

    const button = screen.getByRole("button", { name: "Connecting…" });
    expect(button).toBeDisabled();
  });

  it("shows Mute/Leave controls once connected here, hiding the Join button", () => {
    mockMembers();
    mockJoinVoice();
    useVoiceStore.setState({ channelId: "channel-1", status: "connected" });

    renderPanel();

    expect(screen.getByRole("button", { name: /Mute/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Leave/ })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Join Voice" }),
    ).not.toBeInTheDocument();
  });

  it("still shows Join Voice when connected to a different channel", () => {
    mockMembers();
    mockJoinVoice();
    useVoiceStore.setState({ channelId: "channel-2", status: "connected" });

    renderPanel();

    expect(
      screen.getByRole("button", { name: "Join Voice" }),
    ).toBeInTheDocument();
  });

  it("calls toggleMute and leave from their respective buttons", async () => {
    mockMembers();
    mockJoinVoice();
    useVoiceStore.setState({ channelId: "channel-1", status: "connected" });
    const toggleMute = vi.fn();
    const leave = vi.fn();
    const user = userEvent.setup();

    renderPanel({ toggleMute, leave });
    await user.click(screen.getByRole("button", { name: /Mute/ }));
    await user.click(screen.getByRole("button", { name: /Leave/ }));

    expect(toggleMute).toHaveBeenCalledOnce();
    expect(leave).toHaveBeenCalledOnce();
  });

  it("shows Unmute when muted", () => {
    mockMembers();
    mockJoinVoice();
    useVoiceStore.setState({
      channelId: "channel-1",
      status: "connected",
      isMuted: true,
    });

    renderPanel();

    expect(screen.getByRole("button", { name: /Unmute/ })).toBeInTheDocument();
  });

  it("shows the store's error message when this channel's connection failed", () => {
    mockMembers();
    mockJoinVoice();
    useVoiceStore.setState({
      channelId: "channel-1",
      status: "error",
      error: "Microphone permission was denied.",
    });

    renderPanel();

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Microphone permission was denied.",
    );
    expect(
      screen.getByRole("button", { name: "Join Voice" }),
    ).toBeInTheDocument();
  });

  it("shows a generic error when the join request itself fails", () => {
    mockMembers();
    mockJoinVoice({ isError: true });

    renderPanel();

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Failed to request a voice token.",
    );
  });

  it("renders the participant list from voice presence", () => {
    mockMembers();
    mockJoinVoice();
    const queryClient = new QueryClient();
    queryClient.setQueryData(
      ["channels", "channel-1", "voicePresence"],
      ["user-1"],
    );

    renderPanel({ queryClient });

    expect(screen.getByText("alice")).toBeInTheDocument();
    expect(screen.queryByText("bob")).not.toBeInTheDocument();
  });
});
