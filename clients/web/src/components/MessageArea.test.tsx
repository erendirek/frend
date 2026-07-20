import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import MessageArea from "./MessageArea";

vi.mock("./MessageList", () => ({
  default: ({ channelId }: { channelId: string }) => <div>MessageList:{channelId}</div>,
}));
vi.mock("./Composer", () => ({
  default: ({ channelId }: { channelId: string }) => <div>Composer:{channelId}</div>,
}));

describe("MessageArea", () => {
  it("shows a prompt when no channel is selected", () => {
    render(<MessageArea channelId={null} />);

    expect(screen.getByText("Select a channel")).toBeInTheDocument();
  });

  it("renders the message list and composer for the selected channel", () => {
    render(<MessageArea channelId="channel-1" />);

    expect(screen.getByText("MessageList:channel-1")).toBeInTheDocument();
    expect(screen.getByText("Composer:channel-1")).toBeInTheDocument();
  });
});
