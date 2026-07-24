import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import ChannelListItem from "./ChannelListItem";

function renderItem(
  props: Partial<Parameters<typeof ChannelListItem>[0]> = {},
) {
  return render(
    <MemoryRouter>
      <ChannelListItem
        guildId="guild-1"
        id="channel-1"
        name="general"
        kind="guild"
        isSelected={false}
        isOwner={false}
        {...props}
      />
    </MemoryRouter>,
  );
}

describe("ChannelListItem", () => {
  it("renders a guild channel with a literal # prefix", () => {
    renderItem({ kind: "guild", name: "general" });

    expect(screen.getByRole("link", { name: "# general" })).toBeInTheDocument();
  });

  it("renders a voice channel with an icon instead of #", () => {
    renderItem({ kind: "voice", name: "lounge" });

    const link = screen.getByRole("link", { name: "lounge" });
    expect(link).toBeInTheDocument();
    expect(link.querySelector("svg")).toBeInTheDocument();
  });
});
