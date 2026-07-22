import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { guildIconDataUri } from "../lib/avatarIcons";
import GuildIcon from "./GuildIcon";

describe("GuildIcon", () => {
  it("renders a decorative image generated from the seed", () => {
    const { container } = render(<GuildIcon seed="my-guild" />);
    const img = container.querySelector("img");

    expect(img).not.toBeNull();
    expect(img).toHaveAttribute("src", guildIconDataUri("my-guild"));
    expect(img).toHaveAttribute("aria-hidden", "true");
    expect(img).toHaveAttribute("alt", "");
  });

  it("sizes the image per the size prop", () => {
    const { container } = render(<GuildIcon seed="my-guild" size={40} />);
    const img = container.querySelector("img");

    expect(img).toHaveAttribute("width", "40");
    expect(img).toHaveAttribute("height", "40");
  });
});
