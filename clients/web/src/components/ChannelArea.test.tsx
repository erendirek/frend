import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useChannels } from "../lib/useChannels";
import ChannelArea from "./ChannelArea";

vi.mock("../lib/useChannels", () => ({
  useChannels: vi.fn(),
}));
vi.mock("./MessageArea", () => ({
  default: ({ channelId }: { channelId: string | null }) => (
    <div>MessageArea:{channelId}</div>
  ),
}));
vi.mock("./VoiceChannelPanel", () => ({
  default: ({ channelId }: { channelId: string }) => (
    <div>VoiceChannelPanel:{channelId}</div>
  ),
}));

function mockChannels(data: unknown) {
  vi.mocked(useChannels).mockReturnValue({
    data,
    isPending: false,
    isError: false,
  } as never);
}

const noop = () => {};
const noopJoin = () => Promise.resolve();

describe("ChannelArea", () => {
  it("renders MessageArea when no channel is selected", () => {
    mockChannels(undefined);

    render(
      <ChannelArea
        guildId="guild-1"
        channelId={null}
        join={noopJoin}
        leave={noop}
        toggleMute={noop}
      />,
    );

    expect(screen.getByText("MessageArea:")).toBeInTheDocument();
  });

  it("renders MessageArea for a text (guild) channel", () => {
    mockChannels([
      {
        id: "channel-1",
        guild_id: "guild-1",
        name: "general",
        kind: "guild",
        created_at: "t",
      },
    ]);

    render(
      <ChannelArea
        guildId="guild-1"
        channelId="channel-1"
        join={noopJoin}
        leave={noop}
        toggleMute={noop}
      />,
    );

    expect(screen.getByText("MessageArea:channel-1")).toBeInTheDocument();
  });

  it("renders VoiceChannelPanel for a voice channel", () => {
    mockChannels([
      {
        id: "channel-1",
        guild_id: "guild-1",
        name: "lounge",
        kind: "voice",
        created_at: "t",
      },
    ]);

    render(
      <ChannelArea
        guildId="guild-1"
        channelId="channel-1"
        join={noopJoin}
        leave={noop}
        toggleMute={noop}
      />,
    );

    expect(screen.getByText("VoiceChannelPanel:channel-1")).toBeInTheDocument();
  });

  it("renders MessageArea while the channel list hasn't loaded yet", () => {
    mockChannels(undefined);

    render(
      <ChannelArea
        guildId="guild-1"
        channelId="channel-1"
        join={noopJoin}
        leave={noop}
        toggleMute={noop}
      />,
    );

    expect(screen.getByText("MessageArea:channel-1")).toBeInTheDocument();
  });
});
