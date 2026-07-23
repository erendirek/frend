import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { userAvatarDataUri } from "../lib/avatarIcons";
import Avatar from "./Avatar";

describe("Avatar", () => {
  it("renders a decorative image generated from the seed", () => {
    const { container } = render(<Avatar seed="alice" />);
    const img = container.querySelector("img");

    expect(img).not.toBeNull();
    expect(img).toHaveAttribute("src", userAvatarDataUri("alice"));
    expect(img).toHaveAttribute("aria-hidden", "true");
    expect(img).toHaveAttribute("alt", "");
  });

  it("sizes the image per the size prop", () => {
    const { container } = render(<Avatar seed="alice" size={48} />);
    const img = container.querySelector("img");

    expect(img).toHaveAttribute("width", "48");
    expect(img).toHaveAttribute("height", "48");
  });

  it("defaults to a 24px size", () => {
    const { container } = render(<Avatar seed="alice" />);
    const img = container.querySelector("img");

    expect(img).toHaveAttribute("width", "24");
    expect(img).toHaveAttribute("height", "24");
  });
});
